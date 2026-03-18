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
