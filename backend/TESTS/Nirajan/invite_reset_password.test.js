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
  default: jest.fn(() => "654321"),
}));

jest.unstable_mockModule("bcrypt", () => ({
  default: {
    hash: jest.fn().mockResolvedValue("newHashedPassword"),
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

let sql, bcrypt, forgotPassword, resetPassword;

beforeAll(async () => {
  ({ default: sql } = await import("../../src/config/db.js"));
  ({ default: bcrypt } = await import("bcrypt"));
  ({ forgotPassword, resetPassword } = await import(
    "../../src/controllers/authController.js"
  ));
});

// ---------------------------------------------------------------------------
// Build test app
// ---------------------------------------------------------------------------

function buildApp() {
  const app = express();
  app.use(express.json());

  app.post("/forgot-password", (...args) => forgotPassword(...args));
  app.post("/reset-password",  (...args) => resetPassword(...args));

  return app;
}

// ---------------------------------------------------------------------------
// Test Suite
// ---------------------------------------------------------------------------

describe("Forgot / Reset Password API", () => {

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ── Case 1: Sends reset code to a registered email ────────────────────────
  describe("POST /forgot-password", () => {

    it("sends reset code email for a registered email", async () => {

      sql
        .mockResolvedValueOnce([{ id: "user-uuid-1" }]) // SELECT user
        .mockResolvedValueOnce([])                       // DELETE old code
        .mockResolvedValueOnce([]);                      // INSERT new code

      const app = buildApp();

      const res = await request(app)
        .post("/forgot-password")
        .send({ email: "tenant@example.com" });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Password reset code sent to your email");

    });

    // ── Case 2: Returns 404 when email is not registered ────────────────────
    it("returns 404 when the email is not registered", async () => {

      sql.mockResolvedValueOnce([]); // SELECT user → not found

      const app = buildApp();

      const res = await request(app)
        .post("/forgot-password")
        .send({ email: "ghost@example.com" });

      expect(res.status).toBe(404);
      expect(res.body.error).toBe("No account found with that email");

    });

  });

  // ── Case 3: Updates password with a valid code ────────────────────────────
  describe("POST /reset-password", () => {

    it("updates the password successfully with a valid code", async () => {

      sql
        .mockResolvedValueOnce([{ email: "tenant@example.com", code: "654321" }]) // SELECT verification_codes
        .mockResolvedValueOnce([{ password: "oldHashedPassword" }])               // SELECT user password
        .mockResolvedValueOnce([])                                                 // UPDATE password
        .mockResolvedValueOnce([]);                                                // DELETE code

      bcrypt.compare.mockResolvedValueOnce(false); // new !== old

      const app = buildApp();

      const res = await request(app)
        .post("/reset-password")
        .send({ email: "tenant@example.com", code: "654321", newPassword: "newSecure99" });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Password updated successfully");

    });

    // ── Case 4: Returns 400 for an invalid or expired code ──────────────────
    it("returns 400 for an invalid or expired reset code", async () => {

      sql.mockResolvedValueOnce([]); // SELECT verification_codes → not found

      const app = buildApp();

      const res = await request(app)
        .post("/reset-password")
        .send({ email: "tenant@example.com", code: "000000", newPassword: "newSecure99" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Invalid or expired code");

    });

    // ── Case 5: Returns 400 when new password matches the old password ───────
    it("returns 400 when new password is the same as the current password", async () => {

      sql
        .mockResolvedValueOnce([{ email: "tenant@example.com", code: "654321" }]) // SELECT verification_codes
        .mockResolvedValueOnce([{ password: "oldHashedPassword" }]);              // SELECT user password

      bcrypt.compare.mockResolvedValueOnce(true); // new === old

      const app = buildApp();

      const res = await request(app)
        .post("/reset-password")
        .send({ email: "tenant@example.com", code: "654321", newPassword: "sameOldPass1" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("New password cannot be the same as your old password");

    });

    // ── Case 6: Returns 400 when new password is shorter than 8 characters ───
    it("returns 400 when new password is shorter than 8 characters", async () => {

      const app = buildApp();

      const res = await request(app)
        .post("/reset-password")
        .send({ email: "tenant@example.com", code: "654321", newPassword: "short" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Password must be at least 8 characters");

      // db should never be touched for this validation
      expect(sql).not.toHaveBeenCalled();

    });

  });

});
