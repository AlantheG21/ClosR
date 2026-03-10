const request = require("supertest");
const express = require("express");

// ---------------------------------------------------------------------------
// Minimal inline app — replace with require("../../app") once your app is ready
// ---------------------------------------------------------------------------
function buildApp(usersOverride = {}) {
  const app = express();
  app.use(express.json());

  // Deep copy to prevent test pollution
  const users = JSON.parse(JSON.stringify(usersOverride));

  // ── Mock Login Route ──
  app.post("/api/auth/login", (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    // Find user by email
    const user = Object.values(users).find((u) => u.email === email);

    if (!user || user.password !== password) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    // Successful login - return mock token
    return res.status(200).json({
      message: "Login successful",
      token: "mock-jwt-token",
      user: { id: user.id, username: user.username, email: user.email },
    });
  });

  // ── Mock Logout Route ──
  app.post("/api/auth/logout", (req, res) => {
    // However, if you clear cookies or blacklist tokens on the server, logout will not be client side it would happen here.
    return res.status(200).json({ message: "Logged out successfully" });
  });

  return app;
}

// ---------------------------------------------------------------------------
// Shared Fixtures (Mock Database)
// ---------------------------------------------------------------------------
const MOCK_USERS = {
  user1: {
    id: "user1",
    username: "johndoe",
    email: "john@example.com",
    password: "StrongPassword123!",
  },
};

// ---------------------------------------------------------------------------
// Test Suite
// ---------------------------------------------------------------------------
describe("Authentication Endpoints", () => {
  let app;

  beforeEach(() => {
    // Re-initialize the app before each test to ensure a clean state
    app = buildApp(MOCK_USERS);
  });

  // ── POST /api/auth/login ──────────────────────────────────────────────────
  describe("POST /api/auth/login", () => {
    it("should return 200 and a token when providing valid credentials", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "john@example.com",
        password: "StrongPassword123!",
      });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Login successful");
      expect(res.body.token).toBe("mock-jwt-token");
      expect(res.body.user.username).toBe("johndoe");
    });

    it("should return 401 when providing an incorrect password", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "john@example.com",
        password: "WrongPassword!",
      });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Invalid credentials");
    });

    it("should return 401 when providing an unregistered email", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "nobody@example.com",
        password: "SomePassword123!",
      });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Invalid credentials");
    });

    it("should return 400 when missing email or password fields", async () => {
      const res = await request(app).post("/api/auth/login").send({
        email: "john@example.com",
        // missing password
      });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/required/i);
    });
  });

  // ── POST /api/auth/logout ─────────────────────────────────────────────────
  describe("POST /api/auth/logout", () => {
    it("should return 200 and a success message upon logout", async () => {
      const res = await request(app)
        .post("/api/auth/logout")
        .set("Authorization", "Bearer mock-jwt-token");

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Logged out successfully");
    });
  });
});