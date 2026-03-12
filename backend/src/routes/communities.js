import express                    from 'express';
import sql                        from '../config/db.js';
import { authenticateToken }      from '../middleware/auth.js';
import { getAccessStrategy }      from '../strategies/communityAccess.js';

const router = express.Router();

// All community routes require a valid JWT
router.use(authenticateToken);

// -----------------------------------------------------------------------------
// GET /communities
// Returns a list of all available communities.
// Any authenticated user can browse before joining.
// -----------------------------------------------------------------------------
router.get('/', async (_req, res) => {
  try {
    const communities = await sql`
      SELECT id, name, description, created_at
      FROM communities
      ORDER BY name
    `;
    res.json(communities);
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
  const userId      = req.user.userId; // UUID from JWT payload

  if (isNaN(communityId)) {
    return res.status(400).json({ error: 'Invalid community ID' });
  }

  try {
    // 1. Verify community exists
    const communityResult = await sql`
      SELECT id FROM communities WHERE id = ${communityId}
    `;
    if (communityResult.length === 0) {
      return res.status(404).json({ error: 'Community not found' });
    }

    // 2. Fetch user data needed for access decisions
    const userResult = await sql`
      SELECT id, role, community_id, guest_expires_at
      FROM users
      WHERE id = ${userId}
    `;
    if (userResult.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult[0];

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
    await sql`
      UPDATE users SET community_id = ${communityId} WHERE id = ${userId}
    `;
    await sql`
      INSERT INTO join_history (user_id, community_id) VALUES (${userId}, ${communityId})
    `;

    // 6. Delegate response shape to the strategy
    return res.status(200).json(strategy.buildResponse(user));

  } catch (err) {
    console.error('POST /communities/:id/join error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
