import request from 'supertest';
import app from '../src/app.js';
import sql from '../src/config/db.js';
import jwt from 'jsonwebtoken';

// ─── Setup & Teardown ────────────────────────────────────────────────────────

let testToken;
let testUserId;

beforeAll(async () => {
  // Insert a dummy user to fetch
  const result = await sql`
    INSERT INTO users (email, password, display_name, apartment_number, residents_count, interests, verified)
    VALUES ('publicprofile@test.com', 'hashedpass', 'Test User', '99', 1, 'Testing', true)
    RETURNING id
  `;
  testUserId = result[0].id;

  // Generate a valid token
  testToken = jwt.sign({ userId: testUserId }, process.env.JWT_SECRET, { expiresIn: '1h' });
});

afterAll(async () => {
  // Cleanup
  await sql`DELETE FROM users WHERE id = ${testUserId}`;

  await sql.end();
});

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe('GET /api/auth/users/:userId (Public Profile)', () => {

  it('should return 401 if no auth token is provided', async () => {
    const res = await request(app).get(`/api/auth/users/${testUserId}`);
    expect(res.status).toBe(401);
  });

  it('should return 404 if the user does not exist', async () => {
    // Generate a valid UUID that isn't in the DB
    const fakeId = '00000000-0000-0000-0000-000000000000';
    const res = await request(app)
      .get(`/api/auth/users/${fakeId}`)
      .set('Authorization', `Bearer ${testToken}`);

    expect(res.status).toBe(404);
    expect(res.body.error).toBe('User not found');
  });

  it('should successfully return the public profile payload', async () => {
    const res = await request(app)
      .get(`/api/auth/users/${testUserId}`)
      .set('Authorization', `Bearer ${testToken}`);

    expect(res.status).toBe(200);

    // Check that sensitive data (like password or role) is NOT returned
    expect(res.body).not.toHaveProperty('password');
    expect(res.body).not.toHaveProperty('role');

    // Check that public data IS returned
    expect(res.body).toHaveProperty('id', testUserId);
    expect(res.body).toHaveProperty('email', 'publicprofile@test.com');
    expect(res.body).toHaveProperty('display_name', 'Test User');
    expect(res.body).toHaveProperty('apartment_number', '99');
    expect(res.body).toHaveProperty('residents_count', 1);
    expect(res.body).toHaveProperty('interests', 'Testing');
  });
});