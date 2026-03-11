const express    = require('express');
const router     = express.Router();
const pool       = require('../db');
const redis      = require('../redis');
const upload     = require('../middleware/upload');
const { authenticateToken, requireSameCommunity } = require('../middleware/auth');
const { validate }                                = require('../validators/postValidator');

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
router.post('/', upload.single('image'), async (req, res) => {
  const { content, expiresInHours } = req.body;
  const userId = req.user.id;

  // 1. Validate text fields (TC-05.3: empty content → error)
  const { valid, error } = validate({ content, expiresInHours });
  if (!valid) {
    return res.status(400).json({ error });
  }

  try {
    // 2. Fetch user's community_id from DB
    //    (community_id may not be in the JWT if Oscar's login was built before SC-03)
    const userResult = await pool.query(
      'SELECT community_id FROM users WHERE id = $1',
      [userId]
    );
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { community_id } = userResult.rows[0];
    if (!community_id) {
      return res.status(403).json({ error: 'You must join a community before posting' });
    }

    // 3. Compute expiration timestamp
    const expiresAt = new Date(Date.now() + Number(expiresInHours) * 60 * 60 * 1000);

    // 4. Build image URL — null when no file was uploaded (TC-05.1 vs TC-05.2)
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;

    // 5. Insert post into PostgreSQL (TC-05.4: correct user_id and community_id)
    const result = await pool.query(
      `INSERT INTO posts (user_id, community_id, content, image_url, expires_at)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, user_id, community_id, content, image_url, expires_at, created_at`,
      [userId, community_id, content.trim(), imageUrl, expiresAt]
    );

    const post = result.rows[0];

    // 6. Set Redis TTL so the post key auto-expires (expiration timer requirement)
    const ttlSeconds = Number(expiresInHours) * 60 * 60;
    await redis.set(`post:${post.id}`, JSON.stringify(post), { EX: ttlSeconds });

    return res.status(201).json(post);

  } catch (err) {
    console.error('POST /posts error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// -----------------------------------------------------------------------------
// GET /posts
// Returns all active (non-expired) posts for the authenticated user's community.
// Uses expires_at in PostgreSQL as the source of truth.
// requireSameCommunity is NOT used here because the community is derived from
// the user's own profile, not a URL param.
// -----------------------------------------------------------------------------
router.get('/', async (req, res) => {
  const userId = req.user.id;

  try {
    // 1. Get user's community
    const userResult = await pool.query(
      'SELECT community_id FROM users WHERE id = $1',
      [userId]
    );
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { community_id } = userResult.rows[0];
    if (!community_id) {
      return res.status(403).json({ error: 'You must join a community before viewing posts' });
    }

    // 2. Return only posts that have not yet expired
    const result = await pool.query(
      `SELECT id, user_id, community_id, content, image_url, expires_at, created_at
       FROM posts
       WHERE community_id = $1
         AND expires_at   > NOW()
       ORDER BY created_at DESC`,
      [community_id]
    );

    return res.json(result.rows);

  } catch (err) {
    console.error('GET /posts error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
