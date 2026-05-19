import sql from '../config/db.js';

export async function validateInviteCode(req, res) {
  const { code } = req.body;

  if (!code || typeof code !== 'string') {
    return res.status(400).json({ error: 'Invite code is required.' });
  }

  try {
    const [apartment] = await sql`
      SELECT id, name, units, floors, admin_name
      FROM apartments
      WHERE invite_code = ${code.trim().toUpperCase()}
      LIMIT 1
    `;

    if (!apartment) {
      return res.status(404).json({ error: 'Invalid invite code.' });
    }

    return res.status(200).json({ apartment });
  } catch (error) {
    console.error('Validate invite error:', error);
    return res.status(500).json({ error: 'Server error.' });
  }
}