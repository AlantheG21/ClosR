import express from 'express';
import sql     from '../config/db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

router.use(authenticateToken);

// Verify the requesting user is an admin
async function requireAdmin(req, res, next) {
  try {
    const [user] = await sql`SELECT role FROM users WHERE id = ${req.user.userId}`;
    if (!user || user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    next();
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
}

router.use(requireAdmin);

// -----------------------------------------------------------------------------
// GET /admin/members
// Returns all tenants in the admin's apartment (excludes the admin themselves).
// -----------------------------------------------------------------------------
router.get('/members', async (req, res) => {
  try {
    const [admin] = await sql`SELECT apartment_id FROM users WHERE id = ${req.user.userId}`;
    if (!admin?.apartment_id) {
      return res.status(403).json({ error: 'Admin has no apartment' });
    }

    const members = await sql`
      SELECT id, email, display_name, apartment_number, role, created_at
      FROM users
      WHERE apartment_id = ${admin.apartment_id}
        AND id != ${req.user.userId}
      ORDER BY created_at ASC
    `;

    res.json(members);
  } catch (err) {
    console.error('GET /admin/members error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// -----------------------------------------------------------------------------
// DELETE /admin/members/:userId
// Removes a tenant from the apartment by setting their apartment_id to null.
// Cannot remove another admin.
// -----------------------------------------------------------------------------
router.delete('/members/:userId', async (req, res) => {
  const { userId } = req.params;

  try {
    const [admin] = await sql`SELECT apartment_id FROM users WHERE id = ${req.user.userId}`;
    if (!admin?.apartment_id) {
      return res.status(403).json({ error: 'Admin has no apartment' });
    }

    const [target] = await sql`
      SELECT id, role FROM users
      WHERE id = ${userId} AND apartment_id = ${admin.apartment_id}
    `;
    if (!target) {
      return res.status(404).json({ error: 'User not found in this apartment' });
    }
    if (target.role === 'admin') {
      return res.status(403).json({ error: 'Cannot remove another admin' });
    }

    await sql`UPDATE users SET apartment_id = NULL WHERE id = ${userId}`;

    res.json({ message: 'Member removed from apartment' });
  } catch (err) {
    console.error('DELETE /admin/members error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
