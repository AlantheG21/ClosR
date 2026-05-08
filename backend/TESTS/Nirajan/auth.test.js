import { jest } from "@jest/globals";
import request from "supertest";
import express from "express";

// ---------------------------------------------------------------------------
// Mock dependencies (must use unstable_mockModule for ESM)
// ---------------------------------------------------------------------------

jest.unstable_mockModule("../../src/config/db.js", () => ({
  default: jest.fn(),
}));

jest.unstable_mockModule("../../src/services/emailService.js", () => ({
  sendVerificationEmail: jest.fn(),
  sendPasswordResetEmail: jest.fn(),
}));

jest.unstable_mockModule("../../src/utils/generateCode.js", () => ({
  default: jest.fn(() => "123456"),
}));

jest.unstable_mockModule("bcrypt", () => ({
  default: {
    hash: jest.fn().mockResolvedValue("hashedPassword"),
    compare: jest.fn(),
  },
}));

jest.unstable_mockModule("jsonwebtoken", () => ({
  default: {
    sign: jest.fn(() => "mockToken"),
  },
}));

// ---------------------------------------------------------------------------
// Import modules AFTER mocks (dynamic import required for ESM mocking)
// ---------------------------------------------------------------------------

let sql, bcrypt, register, verifyCode, login, logout;

beforeAll(async () => {
  ({ default: sql } = await import("../../src/config/db.js"));
  ({ default: bcrypt } = await import("bcrypt"));
  ({ register, verifyCode, login, logout } = await import(
    "../../src/controllers/authController.js"
  ));
});

// ---------------------------------------------------------------------------
// Build test app
// ---------------------------------------------------------------------------

function buildApp() {
  const app = express();
  app.use(express.json());

  app.post("/register", (...args) => register(...args));
  app.post("/verify", (...args) => verifyCode(...args));
  app.post("/login", (...args) => login(...args));
  app.post("/logout", (...args) => logout(...args));

  return app;
}

// ---------------------------------------------------------------------------
// Test Suite
// ---------------------------------------------------------------------------

describe("Authentication API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ── Case 1: Register user ─────────────────────────
  describe("POST /register", () => {
    it("sends verification email and returns success message", async () => {
      sql
        .mockResolvedValueOnce([])                // 1. existing email check
        .mockResolvedValueOnce([{ id: 'apt1' }])  // 2. apartment invite code check
        .mockResolvedValueOnce([]);               // 3. insert verification code

      const app = buildApp();

      const res = await request(app)
        .post("/register")
        .send({
          email: "test@example.com",
          inviteCode: "ABCDEF" // Must send inviteCode
        });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Verification code sent"); // Fixed string
    });
  });

  // ── Case 2: Verify code ─────────────────────────
  describe("POST /verify", () => {
    it("registers user when verification code is valid", async () => {
      sql
        .mockResolvedValueOnce([{ email: "test@example.com", code: "123456" }]) // 1. Check code
        .mockResolvedValueOnce([{ id: 'apt1' }])                                // 2. Check apartment
        .mockResolvedValueOnce([])                                              // 3. Insert user
        .mockResolvedValueOnce([]);                                             // 4. Delete code

      const app = buildApp();

      const res = await request(app)
        .post("/verify")
        .send({
          email: "test@example.com",
          code: "123456",
          password: "password123",
          inviteCode: "ABCDEF",     // Must send inviteCode
          displayName: "Test User"
        });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("User registered successfully");
    });

    it("returns error for invalid verification code", async () => {
      sql.mockResolvedValueOnce([]); // Code lookup fails

      const app = buildApp();

      const res = await request(app)
        .post("/verify")
        .send({
          email: "test@example.com",
          code: "999999",
          password: "password123"
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Invalid or expired code"); // Fixed string
    });
  });

  // ── Case 3: Login ─────────────────────────
  describe("POST /login", () => {
    it("returns JWT token for valid credentials", async () => {
      sql.mockResolvedValueOnce([
        { id: 1, email: "test@example.com", password: "hashedPassword", role: "tenant", name: "Apt1", units: 10, floors: 2 }
      ]);

      bcrypt.compare.mockResolvedValueOnce(true);

      const app = buildApp();

      const res = await request(app)
        .post("/login")
        .send({
          email: "test@example.com",
          password: "password123"
        });

      expect(res.status).toBe(200);
      expect(res.body.token).toBe("mockToken");
    });

    it("returns error if user not found", async () => {
      sql.mockResolvedValueOnce([]);

      const app = buildApp();

      const res = await request(app)
        .post("/login")
        .send({
          email: "unknown@example.com",
          password: "password123"
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("User not found");
    });
  });

  // ── Case 4: Logout ─────────────────────────
  describe("POST /logout", () => {
    it("logs out successfully", async () => {
      const app = buildApp();

      const res = await request(app).post("/logout");

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Logged out successfully"); // Fixed string
    });
  });
});