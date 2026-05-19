import { jest } from "@jest/globals";
import request from "supertest";
import express from "express";

// ---------------------------------------------------------------------------
// Mock dependencies (must use unstable_mockModule for ESM)
// ---------------------------------------------------------------------------

jest.unstable_mockModule("../../src/config/db.js", () => ({
  default: jest.fn(),
}));

jest.unstable_mockModule("bcrypt", () => ({
  default: {
    hash: jest.fn().mockResolvedValue("hashedPassword"),
    compare: jest.fn(),
  },
}));

jest.unstable_mockModule("jsonwebtoken", () => ({
  default: {
    sign: jest.fn(() => "mockAdminToken"),
    verify: jest.fn(),
  },
}));

jest.unstable_mockModule("../../src/services/emailService.js", () => ({
  sendVerificationEmail: jest.fn(),
  sendPasswordResetEmail: jest.fn(),
}));

jest.unstable_mockModule("../../src/utils/generateCode.js", () => ({
  default: jest.fn(() => "123456"),
}));

// ---------------------------------------------------------------------------
// Import modules AFTER mocks (dynamic import required for ESM mocking)
// ---------------------------------------------------------------------------

let sql, bcrypt, jwt, login;
let authenticateToken;

beforeAll(async () => {
  ({ default: sql } = await import("../../src/config/db.js"));
  ({ default: bcrypt } = await import("bcrypt"));
  ({ default: jwt } = await import("jsonwebtoken"));
  ({ login } = await import("../../src/controllers/authController.js"));
  ({ authenticateToken } = await import("../../src/middleware/auth.js"));
});

beforeEach(() => {
  jest.clearAllMocks();
  jwt.sign.mockReturnValue("mockAdminToken");

  // Suppress console.error in terminal for expected DB failures
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  // Restore console.error after each test
  console.error.mockRestore();
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildApp() {
  const app = express();
  app.use(express.json());
  app.post("/login", (...args) => login(...args));
  return app;
}

function buildProtectedApp() {
  const app = express();
  app.use(express.json());
  app.get("/admin/dashboard", (...args) => authenticateToken(...args), (req, res) => {
    res.json({ message: "Welcome admin", userId: req.user.userId });
  });
  return app;
}

// Shared mock data
const adminUser = {
  id: "uuid-admin-001",
  password: "hashedAdminPassword",
  role: "admin",
  name: "Sunset Apartments",
  units: 50,
  floors: 5,
};

const tenantUser = {
  id: "uuid-tenant-001",
  password: "hashedTenantPassword",
  role: "tenant",
  name: "Sunset Apartments",
  units: 50,
  floors: 5,
};

// ---------------------------------------------------------------------------
// Test Suite
// ---------------------------------------------------------------------------

describe("Admin Login Workflow", () => {

  // ── Happy Path ────────────────────────────────────────────────────────────

  describe("Successful admin login", () => {

    it("returns token, role:'admin', and apartment data for a valid admin", async () => {
      sql.mockResolvedValueOnce([adminUser]);
      bcrypt.compare.mockResolvedValueOnce(true);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "admin@sunset.com", password: "adminPass123" });

      expect(res.status).toBe(200);
      expect(res.body.token).toBe("mockAdminToken");
      expect(res.body.role).toBe("admin");
      expect(res.body.apartment).toEqual({
        name: "Sunset Apartments",
        units: 50,
        floors: 5,
      });
    });

    it("returns role:'tenant' when a tenant logs in (role distinction is correct)", async () => {
      sql.mockResolvedValueOnce([tenantUser]);
      bcrypt.compare.mockResolvedValueOnce(true);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "tenant@sunset.com", password: "tenantPass123" });

      expect(res.status).toBe(200);
      expect(res.body.role).toBe("tenant");
    });

    it("always includes the role field in the login response", async () => {
      sql.mockResolvedValueOnce([adminUser]);
      bcrypt.compare.mockResolvedValueOnce(true);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "admin@sunset.com", password: "adminPass123" });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("role");
    });

    it("signs a JWT with the admin's userId", async () => {
      sql.mockResolvedValueOnce([adminUser]);
      bcrypt.compare.mockResolvedValueOnce(true);

      await request(buildApp())
        .post("/login")
        .send({ email: "admin@sunset.com", password: "adminPass123" });

      expect(jwt.sign).toHaveBeenCalledWith(
        { userId: adminUser.id },
        process.env.JWT_SECRET,
        { expiresIn: "7d" }
      );
    });

    it("admin with no linked apartment still logs in (LEFT JOIN returns null fields)", async () => {
      const adminNoApartment = {
        id: "uuid-admin-002",
        password: "hashedAdminPassword",
        role: "admin",
        name: null,
        units: null,
        floors: null,
      };

      sql.mockResolvedValueOnce([adminNoApartment]);
      bcrypt.compare.mockResolvedValueOnce(true);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "orphan_admin@example.com", password: "adminPass123" });

      expect(res.status).toBe(200);
      expect(res.body.role).toBe("admin");
      expect(res.body.apartment).toEqual({ name: null, units: null, floors: null });
    });

  });

  // ── Wrong Credentials ────────────────────────────────────────────────────

  describe("Failed admin login - wrong credentials", () => {

    it("returns 400 if admin email does not exist in the database", async () => {
      sql.mockResolvedValueOnce([]);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "nonexistent_admin@example.com", password: "somePass" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("User not found");
    });

    it("returns 400 if admin password is incorrect", async () => {
      sql.mockResolvedValueOnce([adminUser]);
      bcrypt.compare.mockResolvedValueOnce(false);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "admin@sunset.com", password: "wrongPassword" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Invalid password");
    });

    it("does not return a token when password is wrong", async () => {
      sql.mockResolvedValueOnce([adminUser]);
      bcrypt.compare.mockResolvedValueOnce(false);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "admin@sunset.com", password: "wrongPassword" });

      expect(res.body.token).toBeUndefined();
    });

    it("does not reveal role when password is wrong", async () => {
      sql.mockResolvedValueOnce([adminUser]);
      bcrypt.compare.mockResolvedValueOnce(false);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "admin@sunset.com", password: "wrongPassword" });

      expect(res.body.role).toBeUndefined();
    });

  });

  // ── Missing / Malformed Input ─────────────────────────────────────────────

  describe("Edge cases - missing or malformed input", () => {

    it("returns 400 when email is missing from request body", async () => {
      sql.mockResolvedValueOnce([]);

      const res = await request(buildApp())
        .post("/login")
        .send({ password: "adminPass123" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("User not found");
    });

    it("returns 400 when password is missing from request body", async () => {
      sql.mockResolvedValueOnce([adminUser]);
      bcrypt.compare.mockResolvedValueOnce(false);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "admin@sunset.com" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Invalid password");
    });

    it("returns 400 when both email and password are missing", async () => {
      sql.mockResolvedValueOnce([]);

      const res = await request(buildApp())
        .post("/login")
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("User not found");
    });

    it("returns 400 when an empty string is sent as email", async () => {
      sql.mockResolvedValueOnce([]);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "", password: "adminPass123" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("User not found");
    });

    it("returns 400 when an empty string is sent as password", async () => {
      sql.mockResolvedValueOnce([adminUser]);
      bcrypt.compare.mockResolvedValueOnce(false);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "admin@sunset.com", password: "" });

      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Invalid password");
    });

  });

  // ── Database Errors ───────────────────────────────────────────────────────

  describe("Edge cases - database failures", () => {

    it("returns 500 when the database throws an unexpected error during login", async () => {
      sql.mockRejectedValueOnce(new Error("DB connection timeout"));

      const app = express();
      app.use(express.json());
      app.post("/login", async (req, res, next) => {
        try {
          await login(req, res);
        } catch (e) {
          next(e);
        }
      });
      app.use((_err, _req, res, _next) => {
        res.status(500).json({ error: "Internal server error" });
      });

      const res = await request(app)
        .post("/login")
        .send({ email: "admin@sunset.com", password: "adminPass123" });

      expect(res.status).toBe(500);
    });

    it("does not leak database error details to the client", async () => {
      sql.mockRejectedValueOnce(new Error("relation 'users' does not exist"));

      const app = express();
      app.use(express.json());
      app.post("/login", async (req, res, next) => {
        try {
          await login(req, res);
        } catch (e) {
          next(e);
        }
      });
      app.use((_err, _req, res, _next) => {
        res.status(500).json({ error: "Internal server error" });
      });

      const res = await request(app)
        .post("/login")
        .send({ email: "admin@sunset.com", password: "adminPass123" });

      expect(res.body.error).not.toMatch(/relation|users|does not exist/i);
    });

  });

  // ── Role Integrity ────────────────────────────────────────────────────────

  describe("Role integrity checks", () => {

    it("admin role value is exactly 'admin' (lowercase, no extra characters)", async () => {
      sql.mockResolvedValueOnce([adminUser]);
      bcrypt.compare.mockResolvedValueOnce(true);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "admin@sunset.com", password: "adminPass123" });

      expect(res.body.role).toBe("admin");
      expect(res.body.role).not.toBe("Admin");
      expect(res.body.role).not.toBe("ADMIN");
    });

    it("tenant role value is exactly 'tenant' (lowercase, no extra characters)", async () => {
      sql.mockResolvedValueOnce([tenantUser]);
      bcrypt.compare.mockResolvedValueOnce(true);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "tenant@sunset.com", password: "tenantPass123" });

      expect(res.body.role).toBe("tenant");
      expect(res.body.role).not.toBe("Tenant");
      expect(res.body.role).not.toBe("TENANT");
    });

    it("login response shape contains token, role, and apartment", async () => {
      sql.mockResolvedValueOnce([adminUser]);
      bcrypt.compare.mockResolvedValueOnce(true);

      const res = await request(buildApp())
        .post("/login")
        .send({ email: "admin@sunset.com", password: "adminPass123" });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("token");
      expect(res.body).toHaveProperty("role");
      expect(res.body).toHaveProperty("apartment");
    });

  });

  // ── Auth Middleware - Token Verification ──────────────────────────────────

  describe("authenticateToken middleware (protects admin routes)", () => {

    it("returns 401 when no Authorization header is provided", async () => {
      const res = await request(buildProtectedApp())
        .get("/admin/dashboard");

      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Access token required");
    });

    it("returns 401 when Authorization header is present but token is empty", async () => {
      const res = await request(buildProtectedApp())
        .get("/admin/dashboard")
        .set("Authorization", "Bearer ");

      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Access token required");
    });

    it("returns 403 when the token is invalid", async () => {
      jwt.verify.mockImplementationOnce((_token, _secret, cb) => {
        cb(new Error("invalid signature"), null);
      });

      const res = await request(buildProtectedApp())
        .get("/admin/dashboard")
        .set("Authorization", "Bearer invalidtoken");

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("Invalid or expired token");
    });

    it("returns 403 when the token is expired", async () => {
      const expiredError = new Error("jwt expired");
      expiredError.name = "TokenExpiredError";

      jwt.verify.mockImplementationOnce((_token, _secret, cb) => {
        cb(expiredError, null);
      });

      const res = await request(buildProtectedApp())
        .get("/admin/dashboard")
        .set("Authorization", "Bearer expiredtoken");

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("Invalid or expired token");
    });

    it("returns 403 when token is malformed (not a valid JWT)", async () => {
      jwt.verify.mockImplementationOnce((_token, _secret, cb) => {
        cb(new Error("jwt malformed"), null);
      });

      const res = await request(buildProtectedApp())
        .get("/admin/dashboard")
        .set("Authorization", "Bearer not.a.jwt");

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("Invalid or expired token");
    });

    it("allows access and attaches userId to req.user when token is valid", async () => {
      jwt.verify.mockImplementationOnce((_token, _secret, cb) => {
        cb(null, { userId: "uuid-admin-001", iat: 1000, exp: 9999999999 });
      });

      const res = await request(buildProtectedApp())
        .get("/admin/dashboard")
        .set("Authorization", "Bearer mockAdminToken");

      expect(res.status).toBe(200);
      expect(res.body.userId).toBe("uuid-admin-001");
    });

    it("rejects token passed without 'Bearer' scheme", async () => {
      // Without 'Bearer ' prefix, split(' ')[1] is undefined → 401
      const res = await request(buildProtectedApp())
        .get("/admin/dashboard")
        .set("Authorization", "mockAdminToken");

      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Access token required");
    });

  });

});