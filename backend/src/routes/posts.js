import express  from 'express';
import sql      from '../config/db.js';
import redis    from '../config/redis.js';
import upload   from '../middleware/upload.js';
import { authenticateToken } from '../middleware/auth.js';
import { validate }          from '../validators/postValidator.js';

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
//   content       (string, required)
//   expiresInHours (number, required — one of 1, 6, 24, 48)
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

    const { content, expiresInHours } = req.body;
    const userId = req.user.userId;

    // 1. Validate text fields (TC-05.3: empty content → error)
    const { valid, error } = validate({ content, expiresInHours });
    if (!valid) {
      return res.status(400).json({ error });
    }

    try {
      // 2. Fetch user's community_id from DB
      const [user] = await sql`SELECT community_id FROM users WHERE id = ${userId}`;
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      const { community_id } = user;
      if (!community_id) {
        return res.status(403).json({ error: 'You must join a community before posting' });
      }

      // 3. Compute expiration timestamp
      const expiresAt = new Date(Date.now() + Number(expiresInHours) * 60 * 60 * 1000);

      // 4. Build image URL — null when no file was uploaded (TC-05.1 vs TC-05.2)
      const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;

      // 5. Insert post into PostgreSQL (TC-05.4: correct user_id and community_id)
      const [post] = await sql`
        INSERT INTO posts (user_id, community_id, content, image_url, expires_at)
        VALUES (${userId}, ${community_id}, ${content.trim()}, ${imageUrl}, ${expiresAt})
        RETURNING id, user_id, community_id, content, image_url, expires_at, created_at
      `;

      // 6. Set Redis TTL so the post key auto-expires (expiration timer requirement)
      const ttlSeconds = Number(expiresInHours) * 60 * 60;
      await redis.set(`post:${post.id}`, JSON.stringify(post), { EX: ttlSeconds });

      return res.status(201).json(post);

    } catch (err) {
      console.error('POST /posts error:', err);
      res.status(500).json({ error: 'Server error' });
    }
  });
});

// -----------------------------------------------------------------------------
// GET /posts
// Returns all active (non-expired) posts for the authenticated user's community.
// Uses expires_at in PostgreSQL as the source of truth.
// -----------------------------------------------------------------------------
router.get('/', async (req, res) => {
  const userId = req.user.userId;

  try {
    // 1. Get user's community
    const [user] = await sql`SELECT community_id FROM users WHERE id = ${userId}`;
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { community_id } = user;
    if (!community_id) {
      return res.status(403).json({ error: 'You must join a community before viewing posts' });
    }

    // 2. Return only posts that have not yet expired
    const posts = await sql`
      SELECT id, user_id, community_id, content, image_url, expires_at, created_at
      FROM posts
      WHERE community_id = ${community_id}
        AND expires_at   > NOW()
      ORDER BY created_at DESC
    `;

    return res.json(posts);

  } catch (err) {
    console.error('GET /posts error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
