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
// -----------------------------------------------------------------------------
router.post('/', (req, res) => {
  upload.single('image')(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: uploadErr.message });
    }

    const { content, expiration_option } = req.body;
    const userId = req.user.userId;

    const { valid, error, ttlSeconds } = validate({ content, expiration_option });
    if (!valid) {
      return res.status(400).json({ error });
    }

    try {
      const [user] = await sql`SELECT apartment_id, display_name FROM users WHERE id = ${userId}`;
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      const { apartment_id } = user;
      if (!apartment_id) {
        return res.status(403).json({ error: 'You must enter a lock code before posting' });
      }

      const expiresAt = new Date(Date.now() + ttlSeconds * 1000);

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

      const [post] = await sql`
        INSERT INTO posts (user_id, apartment_id, content, image_url, expires_at)
        VALUES (${userId}, ${apartment_id}, ${content.trim()}, ${imageUrl}, ${expiresAt})
        RETURNING id, user_id, apartment_id, content, image_url, expires_at, created_at
      `;

      await redis.set(`post:${post.id}`, JSON.stringify(post), { EX: ttlSeconds });

      try {
        getIo().to(apartment_id).emit('new_post', { ...post, author_name: user.display_name ?? null });
      } catch (e) {
        console.error('Socket emit error (new_post):', e);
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
    const [user] = await sql`SELECT apartment_id FROM users WHERE id = ${userId}`;
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { apartment_id } = user;
    if (!apartment_id) {
      return res.status(403).json({ error: 'You must enter a lock code before viewing posts' });
    }

    const posts = await sql`
      SELECT
        p.id, p.user_id, p.apartment_id, p.content,
        p.image_url, p.expires_at, p.created_at,
        u.display_name                                        AS author_name,
        COUNT(DISTINCT l.id)::int                             AS like_count,
        COUNT(DISTINCT r.id)::int                             AS reply_count,
        BOOL_OR(l.user_id = ${userId})                        AS liked_by_me
      FROM posts p
      JOIN  users  u ON u.id = p.user_id
      LEFT JOIN likes   l ON l.post_id = p.id
      LEFT JOIN replies r ON r.post_id = p.id
      WHERE p.apartment_id = ${apartment_id}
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
