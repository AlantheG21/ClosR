const express               = require('express');
const router                = express.Router();
const pool                  = require('../db');
const { authenticateToken } = require('../middleware/auth');
const { getAccessStrategy } = require('../strategies/communityAccess');

// All community routes require a valid JWT
router.use(authenticateToken);

// -----------------------------------------------------------------------------
// GET /communities
// Returns a list of all available communities.
// Any authenticated user can browse before joining.
// -----------------------------------------------------------------------------
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, name, description, created_at FROM communities ORDER BY name'
    );
    res.json(result.rows);
  } catch (err) {
    console.error('GET /communities error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// -----------------------------------------------------------------------------
// POST /communities/:id/join
// Allows an authenticated user to join a verified community.
//
// Role-based logic is fully delegated to the access strategy for the user's
// role (see strategies/communityAccess.js). To support a new role, add a
// strategy class there — this handler never needs to change (OCP).
// -----------------------------------------------------------------------------
router.post('/:id/join', async (req, res) => {
  const communityId = parseInt(req.params.id, 10);
  const userId      = req.user.id;

  if (isNaN(communityId)) {
    return res.status(400).json({ error: 'Invalid community ID' });
  }

  try {
    // 1. Verify community exists
    const communityResult = await pool.query(
      'SELECT id FROM communities WHERE id = $1',
      [communityId]
    );
    if (communityResult.rows.length === 0) {
      return res.status(404).json({ error: 'Community not found' });
    }

    // 2. Fetch user data needed for access decisions
    const userResult = await pool.query(
      'SELECT id, role, community_id, guest_expires_at FROM users WHERE id = $1',
      [userId]
    );
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];

    // 3. Already in a community?
    if (user.community_id !== null) {
      return res.status(400).json({ error: 'You are already a member of a community' });
    }

    // 4. Delegate role-based access check to the appropriate strategy
    const strategy = getAccessStrategy(user.role);
    if (!strategy) {
      return res.status(403).json({ error: 'Access denied: unrecognized role' });
    }

    const access = strategy.canJoin(user);
    if (!access.allowed) {
      return res.status(access.status).json({ error: access.error });
    }

    // 5. Assign user to community and record in join history
    await pool.query(
      'UPDATE users SET community_id = $1 WHERE id = $2',
      [communityId, userId]
    );
    await pool.query(
      'INSERT INTO join_history (user_id, community_id) VALUES ($1, $2)',
      [userId, communityId]
    );

    // 6. Delegate response shape to the strategy
    return res.status(200).json(strategy.buildResponse(user));

  } catch (err) {
    console.error('POST /communities/:id/join error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
