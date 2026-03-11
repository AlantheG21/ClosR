const jwt = require('jsonwebtoken');

// -----------------------------------------------------------------------------
// authenticateToken
// Verifies the Bearer JWT in the Authorization header and attaches the decoded
// payload to req.user.
//
// NOTE FOR OSCAR (login team):
//   When you sign the JWT on login, the payload MUST include:
//     { id, email, role, guest_expires_at }
//   Example:
//     jwt.sign({ id: user.id, email: user.email, role: user.role,
//                guest_expires_at: user.guest_expires_at },
//              process.env.JWT_SECRET, { expiresIn: '7d' })
// -----------------------------------------------------------------------------
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // expects: "Bearer <token>"

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = user; // { id, email, role, guest_expires_at, iat, exp }
    next();
  });
}

// -----------------------------------------------------------------------------
// requireSameCommunity
// Use on routes that return community-specific data (e.g. feed, posts).
// Ensures the authenticated user belongs to the community in the URL param.
// Usage: router.get('/:id/feed', authenticateToken, requireSameCommunity, handler)
// -----------------------------------------------------------------------------
function requireSameCommunity(req, res, next) {
  const requestedCommunityId = parseInt(req.params.id, 10);
  const userCommunityId      = req.user.community_id;

  if (!userCommunityId || userCommunityId !== requestedCommunityId) {
    return res.status(403).json({ error: 'Access denied: you do not belong to this community' });
  }
  next();
}

module.exports = { authenticateToken, requireSameCommunity };
