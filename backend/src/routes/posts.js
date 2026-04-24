import express  from 'express';
import path     from 'path';
import sql      from '../config/db.js';
import redis    from '../config/redis.js';
import upload   from '../middleware/upload.js';
import supabase from '../config/supabaseStorage.js';
import { authenticateToken } from '../middleware/auth.js';
import { validate }          from '../validators/postValidator.js';
import { getIo }             from '../config/socket.js';

const router = express.Router();

// All post routes require a valid JWT
router.use(authenticateToken);

// -----------------------------------------------------------------------------
// POST /posts
// Creates a new post with text content and an optional image.
//
// Accepts multipart/form-data so the image file can be sent in the same
// request as the text fields. If no image is attached, image_url is null.
//
// Body fields:
//   content           (string, required)
//   expiration_option (string, optional — one of '1h', '6h', '24h', '48h'; defaults to '24h')
//
// File field (optional):
//   image         (jpg or png, max 5 MB)
//
// SOLID notes:
//   - upload middleware handles all file concerns (SRP)
//   - validate() handles all input rules (SRP / OCP)
//   - this handler only orchestrates DB writes and Redis TTL
// -----------------------------------------------------------------------------
router.post('/', (req, res) => {
  upload.single('image')(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: uploadErr.message });
    }

    const { content, expiration_option, is_notice } = req.body;
    const userId   = req.user.userId;
    const isNotice = is_notice === 'true';

    // 1. Validate text fields (TC-04.3: empty content → error)
    const { valid, error, ttlSeconds } = validate({ content, expiration_option });
    if (!valid) {
      return res.status(400).json({ error });
    }

    try {
      // 2. Fetch user's apartment_id, display_name, and role from DB
      const [user] = await sql`SELECT apartment_id, display_name, role FROM users WHERE id = ${userId}`;
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      const { apartment_id } = user;
      if (!apartment_id) {
        return res.status(403).json({ error: 'You must enter a lock code before posting' });
      }

      // Only admins can post notices
      if (isNotice && user.role !== 'admin') {
        return res.status(403).json({ error: 'Only admins can post notices' });
      }

      // 3. Compute expiration timestamp
      const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

      // 4. Upload image to Supabase Storage and get public URL — null if no file
      let imageUrl = null;
      if (req.file) {
        const ext      = path.extname(req.file.originalname).toLowerCase() || '.jpg';
        const filename = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;

        const { error: uploadError } = await supabase.storage
          .from('post-images')
          .upload(filename, req.file.buffer, { contentType: req.file.mimetype });

        if (uploadError) {
          console.error('Supabase Storage upload error:', uploadError);
          return res.status(500).json({ error: 'Image upload failed' });
        }

        const { data } = supabase.storage.from('post-images').getPublicUrl(filename);
        imageUrl = data.publicUrl;
      }

      // 5. Insert post into PostgreSQL
      const [post] = await sql`
        INSERT INTO posts (user_id, apartment_id, content, image_url, is_notice, expires_at)
        VALUES (${userId}, ${apartment_id}, ${content.trim()}, ${imageUrl}, ${isNotice}, ${expiresAt})
        RETURNING id, user_id, apartment_id, content, image_url, is_notice, expires_at, created_at
      `;

      // 6. Set Redis TTL so the post key auto-expires
      await redis.set(`post:${post.id}`, JSON.stringify(post), { EX: ttlSeconds });

      // 7. Notify community room — notices and posts use separate events
      const eventName = isNotice ? 'new_notice' : 'new_post';
      try {
        getIo().to(apartment_id).emit(eventName, { ...post, author_name: user.display_name ?? null });
      } catch (e) {
        console.error(`Socket emit error (${eventName}):`, e);
      }

      return res.status(201).json(post);

    } catch (err) {
      console.error('POST /posts error:', err);
      res.status(500).json({ error: 'Server error' });
    }
  });
});

// -----------------------------------------------------------------------------
// GET /posts
// Returns all active posts for the user's apartment, enriched with
// like_count, reply_count, and liked_by_me for the requesting user.
// -----------------------------------------------------------------------------
router.get('/', async (req, res) => {
  const userId = req.user.userId;

  try {
    // 1. Get user's apartment
    const [user] = await sql`SELECT apartment_id FROM users WHERE id = ${userId}`;
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { apartment_id } = user;
    if (!apartment_id) {
      return res.status(403).json({ error: 'You must enter a lock code before viewing posts' });
    }

    // 2. Return only non-notice posts that have not yet expired
    const posts = await sql`
      SELECT
        p.id, p.user_id, p.apartment_id, p.content,
        p.image_url, p.is_notice, p.expires_at, p.created_at,
        u.display_name AS author_name                                        AS author_name,
        COUNT(DISTINCT l.id)::int                             AS like_count,
        COUNT(DISTINCT r.id)::int                             AS reply_count,
        BOOL_OR(l.user_id = ${userId})                        AS liked_by_me
      FROM posts p
      JOIN  users  u ON u.id = p.user_id
      LEFT JOIN likes   l ON l.post_id = p.id
      LEFT JOIN replies r ON r.post_id = p.id
      WHERE p.apartment_id = ${apartment_id}
        AND p.is_notice = false
        AND (p.expires_at IS NULL OR p.expires_at > NOW())
      GROUP BY p.id, u.display_name
      ORDER BY p.created_at DESC
    `;

    return res.json(posts);

  } catch (err) {
    console.error('GET /posts error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// -----------------------------------------------------------------------------
// GET /posts/notices
// Returns all active notices (is_notice = true) for the user's apartment.
// Visible to all apartment members.
// -----------------------------------------------------------------------------
router.get('/notices', async (req, res) => {
  const userId = req.user.userId;

  try {
    const [user] = await sql`SELECT apartment_id FROM users WHERE id = ${userId}`;
    if (!user) return res.status(404).json({ error: 'User not found' });

    const { apartment_id } = user;
    if (!apartment_id) return res.status(403).json({ error: 'You must enter a lock code before viewing notices' });

    const notices = await sql`
      SELECT
        p.id, p.user_id, p.apartment_id, p.content,
        p.image_url, p.is_notice, p.expires_at, p.created_at,
        u.display_name AS author_name
      FROM posts p
      JOIN users u ON u.id = p.user_id
      WHERE p.apartment_id = ${apartment_id}
        AND p.is_notice = true
        AND (p.expires_at IS NULL OR p.expires_at > NOW())
      ORDER BY p.created_at DESC
    `;

    return res.json(notices);

  } catch (err) {
    console.error('GET /posts/notices error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// -----------------------------------------------------------------------------
// POST /posts/:postId/like
// Toggles a like for the authenticated user on the given post.
// Returns { liked, likeCount } and emits like_updated to the community room.
// -----------------------------------------------------------------------------
router.post('/:postId/like', async (req, res) => {
  const userId = req.user.userId;
  const { postId } = req.params;

  try {
    // Verify post exists and belongs to user's apartment
    const [user] = await sql`SELECT apartment_id FROM users WHERE id = ${userId}`;
    if (!user) return res.status(404).json({ error: 'User not found' });

    const [post] = await sql`SELECT apartment_id, expires_at FROM posts WHERE id = ${postId}`;
    if (!post) return res.status(404).json({ error: 'Post not found' });

    if (post.apartment_id !== user.apartment_id) {
      return res.status(403).json({ error: 'Post does not belong to your community' });
    }

    if (post.expires_at && new Date(post.expires_at) < new Date()) {
      return res.status(400).json({ error: 'Cannot like an expired post' });
    }

    // Toggle: delete if exists, insert if not
    const [existing] = await sql`
      SELECT id FROM likes WHERE user_id = ${userId} AND post_id = ${postId}
    `;

    let liked;
    if (existing) {
      await sql`DELETE FROM likes WHERE user_id = ${userId} AND post_id = ${postId}`;
      liked = false;
    } else {
      await sql`INSERT INTO likes (user_id, post_id) VALUES (${userId}, ${postId})`;
      liked = true;
    }

    const [{ count }] = await sql`SELECT COUNT(*)::int AS count FROM likes WHERE post_id = ${postId}`;

    try {
      getIo().to(post.apartment_id).emit('like_updated', { postId, likeCount: count });
    } catch (e) {
      console.error('Socket emit error (like_updated):', e);
    }

    return res.json({ liked, likeCount: count });

  } catch (err) {
    console.error('POST /posts/:postId/like error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// -----------------------------------------------------------------------------
// POST /posts/:postId/replies
// Creates a new reply on the given post.
// Returns the created reply with author_name and emits reply_added.
// -----------------------------------------------------------------------------
router.post('/:postId/replies', async (req, res) => {
  const userId = req.user.userId;
  const { postId } = req.params;
  const { content } = req.body;

  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Reply cannot be empty' });
  }

  try {
    const [user] = await sql`SELECT apartment_id, display_name FROM users WHERE id = ${userId}`;
    if (!user) return res.status(404).json({ error: 'User not found' });

    const [post] = await sql`SELECT apartment_id, expires_at FROM posts WHERE id = ${postId}`;
    if (!post) return res.status(404).json({ error: 'Post not found' });

    if (post.apartment_id !== user.apartment_id) {
      return res.status(403).json({ error: 'Post does not belong to your community' });
    }

    if (post.expires_at && new Date(post.expires_at) < new Date()) {
      return res.status(400).json({ error: 'Cannot reply to an expired post' });
    }

    const [reply] = await sql`
      INSERT INTO replies (user_id, post_id, content)
      VALUES (${userId}, ${postId}, ${content.trim()})
      RETURNING id, user_id, post_id, content, created_at
    `;

    const replyWithAuthor = { ...reply, author_name: user.display_name ?? 'Resident' };

    try {
      getIo().to(post.apartment_id).emit('reply_added', replyWithAuthor);
    } catch (e) {
      console.error('Socket emit error (reply_added):', e);
    }

    return res.status(201).json(replyWithAuthor);

  } catch (err) {
    console.error('POST /posts/:postId/replies error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// -----------------------------------------------------------------------------
// GET /posts/:postId/replies
// Returns all replies for a post, ordered oldest first, with author names.
// -----------------------------------------------------------------------------
router.get('/:postId/replies', async (req, res) => {
  const { postId } = req.params;

  try {
    const [post] = await sql`SELECT id FROM posts WHERE id = ${postId}`;
    if (!post) return res.status(404).json({ error: 'Post not found' });

    const replies = await sql`
      SELECT r.id, r.user_id, r.post_id, r.content, r.created_at,
             u.display_name AS author_name
      FROM replies r
      JOIN users u ON u.id = r.user_id
      WHERE r.post_id = ${postId}
      ORDER BY r.created_at ASC
    `;

    return res.json(replies);

  } catch (err) {
    console.error('GET /posts/:postId/replies error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
