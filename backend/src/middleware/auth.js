import jwt from 'jsonwebtoken';

// =============================================================================
// authenticateToken
// Verifies the Bearer JWT in the Authorization header and attaches the decoded
// payload to req.user.
//
// JWT payload signed by authController.js login:
//   { userId: user.id }   ← userId is the user's UUID from the users table
//
// After this middleware runs, route handlers access the user as:
//   req.user.userId
// =============================================================================
export function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // expects: "Bearer <token>"

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = decoded; // { userId, iat, exp }
    next();
  });
}

// =============================================================================
// requireSameCommunity
// Use on routes that return community-specific data (e.g. feed, posts).
// Ensures the authenticated user belongs to the community in the URL param.
//
// NOTE: community_id is not in the JWT payload — it is fetched from the DB
// by the route handler before this middleware is useful. This guard is
// intended for future routes where community_id is available on req.user
// after an upstream middleware populates it.
//
// Usage: router.get('/:id/feed', authenticateToken, requireSameCommunity, handler)
// =============================================================================
export function requireSameCommunity(req, res, next) {
  const requestedCommunityId = parseInt(req.params.id, 10);
  const userCommunityId      = req.user.community_id;

  if (!userCommunityId || userCommunityId !== requestedCommunityId) {
    return res.status(403).json({ error: 'Access denied: you do not belong to this community' });
  }
  next();
}
