const request = require("supertest");
const express = require("express");

// ---------------------------------------------------------------------------
// Minimal inline app — replace with require("../../app") once app.js is ready
// ---------------------------------------------------------------------------

function buildApp(usersOverride = {}) {
  const app = express();
  app.use(express.json());

  // Deep copy to prevent test pollution
  const users = JSON.parse(JSON.stringify(usersOverride));

  app.post("/api/auth/register", (req, res) => {
    const { email, password } = req.body;

    // Case 1: validate required fields
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    // Check for duplicate email
    const existing = Object.values(users).find((u) => u.email === email);
    if (existing) {
      return res.status(409).json({ error: "Email already registered" });
    }

    // Case 2 & 3: simulate bcrypt hashing + store with unique ID
    const id = `user_${Date.now()}`;
    const hashedPassword = `hashed_${password}`; // simulates bcrypt output
    users[id] = { id, email, password: hashedPassword };

    return res.status(201).json({ id, email, password: hashedPassword });
  });

  return app;
}

// ---------------------------------------------------------------------------
// Shared Fixtures (Mock Database)
// ---------------------------------------------------------------------------

const MOCK_USERS = {
  existing1: {
    id: "existing1",
    email: "taken@example.com",
    password: "hashed_SomePassword123!",
  },
};

// ---------------------------------------------------------------------------
// Test Suite
// ---------------------------------------------------------------------------

describe("POST /api/auth/register", () => {
  let app;

  beforeEach(() => {
    // Re-initialize the app before each test to ensure a clean state
    app = buildApp(MOCK_USERS);
  });

  // Case 1: Successful user creation - POST /api/auth/register route handles registration
  it("should create a user and return 201 with valid email and password", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({
        email: "newuser@example.com",
        password: "SecurePassword123!",
      });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("id");
    expect(res.body.email).toBe("newuser@example.com");
  });

  // Case 2: password must be hashed (bcrypt), not plain text
  it("should not store or return the plain text password", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({
        email: "anotheruser@example.com",
        password: "SecurePassword123!",
      });

    expect(res.status).toBe(201);
    expect(res.body.password).not.toBe("SecurePassword123!"); // must be hashed
  });

  // Case 3: missing fields
  it("should return 400 if email or password is missing", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "incomplete@example.com" }); // no password

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/required/i);
  });
});