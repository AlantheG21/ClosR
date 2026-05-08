import { jest } from "@jest/globals";
import request from "supertest";
import express from "express";

// ---------------------------------------------------------------------------
// Mock dependencies (must use unstable_mockModule for ESM)
// ---------------------------------------------------------------------------

jest.unstable_mockModule("../../src/config/db.js", () => ({
  default: jest.fn(),
}));

jest.unstable_mockModule("jsonwebtoken", () => ({
  default: {
    verify: jest.fn(),
  },
}));

// ---------------------------------------------------------------------------
// Import modules AFTER mocks (dynamic import required for ESM mocking)
// ---------------------------------------------------------------------------

let sql, jwt, adminRouter;

beforeAll(async () => {
  ({ default: sql } = await import("../../src/config/db.js"));
  ({ default: jwt } = await import("jsonwebtoken"));
  ({ default: adminRouter } = await import("../../src/routes/admin.js"));
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  // Default: valid token that resolves to admin user
  jwt.verify.mockImplementation((_token, _secret, cb) => {
    cb(null, { userId: "uuid-admin-001" });
  });
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/admin", adminRouter);
  return app;
}

const AUTH_HEADER = { Authorization: "Bearer mockAdminToken" };

// Shared fixture data
const adminRecord    = { role: "admin" };
const tenantRecord   = { role: "tenant" };
const adminApartment = { apartment_id: "apt-001" };
const noApartment    = { apartment_id: null };

const memberList = [
  { id: "uuid-tenant-001", email: "alice@example.com", display_name: "Alice", apartment_number: "1A", role: "tenant", created_at: "2024-01-01" },
  { id: "uuid-tenant-002", email: "bob@example.com",   display_name: "Bob",   apartment_number: "1B", role: "tenant", created_at: "2024-01-02" },
];

// ---------------------------------------------------------------------------
// Test Suite
// ---------------------------------------------------------------------------

describe("Admin Functions (/admin routes)", () => {

  // ==========================================================================
  // GET /admin/members
  // ==========================================================================

  describe("GET /admin/members", () => {

    // ── Happy Path ────────────────────────────────────────────────────────────

    describe("Success cases", () => {

      it("returns member list for a valid admin with an apartment", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])    // requireAdmin role check
          .mockResolvedValueOnce([adminApartment]) // fetch admin's apartment_id
          .mockResolvedValueOnce(memberList);      // fetch tenants

        const res = await request(buildApp())
          .get("/admin/members")
          .set(AUTH_HEADER);

        expect(res.status).toBe(200);
        expect(res.body).toHaveLength(2);
        expect(res.body[0].email).toBe("alice@example.com");
        expect(res.body[1].email).toBe("bob@example.com");
      });

      it("returns an empty array when the apartment has no other tenants", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([adminApartment])
          .mockResolvedValueOnce([]);

        const res = await request(buildApp())
          .get("/admin/members")
          .set(AUTH_HEADER);

        expect(res.status).toBe(200);
        expect(res.body).toEqual([]);
      });

      it("response objects include expected member fields", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([adminApartment])
          .mockResolvedValueOnce(memberList);

        const res = await request(buildApp())
          .get("/admin/members")
          .set(AUTH_HEADER);

        expect(res.status).toBe(200);
        const member = res.body[0];
        expect(member).toHaveProperty("id");
        expect(member).toHaveProperty("email");
        expect(member).toHaveProperty("display_name");
        expect(member).toHaveProperty("apartment_number");
        expect(member).toHaveProperty("role");
        expect(member).toHaveProperty("created_at");
      });

    });

    // ── Authorization Failures ────────────────────────────────────────────────

    describe("Authorization failures", () => {

      it("returns 401 when no Authorization header is provided", async () => {
        const res = await request(buildApp()).get("/admin/members");
        expect(res.status).toBe(401);
        expect(res.body.error).toBe("Access token required");
      });

      it("returns 401 when the Bearer token is an empty string", async () => {
        const res = await request(buildApp())
          .get("/admin/members")
          .set("Authorization", "Bearer ");

        expect(res.status).toBe(401);
        expect(res.body.error).toBe("Access token required");
      });

      it("returns 403 when the JWT is invalid", async () => {
        jwt.verify.mockImplementationOnce((_t, _s, cb) =>
          cb(new Error("invalid signature"), null)
        );

        const res = await request(buildApp())
          .get("/admin/members")
          .set("Authorization", "Bearer badtoken");

        expect(res.status).toBe(403);
        expect(res.body.error).toBe("Invalid or expired token");
      });

      it("returns 403 when the JWT is expired", async () => {
        const expErr = Object.assign(new Error("jwt expired"), { name: "TokenExpiredError" });
        jwt.verify.mockImplementationOnce((_t, _s, cb) => cb(expErr, null));

        const res = await request(buildApp())
          .get("/admin/members")
          .set("Authorization", "Bearer expiredtoken");

        expect(res.status).toBe(403);
        expect(res.body.error).toBe("Invalid or expired token");
      });

      it("returns 403 when a non-admin (tenant) accesses the route", async () => {
        sql.mockResolvedValueOnce([tenantRecord]); // requireAdmin sees 'tenant'

        const res = await request(buildApp())
          .get("/admin/members")
          .set(AUTH_HEADER);

        expect(res.status).toBe(403);
        expect(res.body.error).toBe("Admin access required");
      });

      it("returns 403 when the user record is not found in the database", async () => {
        sql.mockResolvedValueOnce([]); // requireAdmin finds no user

        const res = await request(buildApp())
          .get("/admin/members")
          .set(AUTH_HEADER);

        expect(res.status).toBe(403);
        expect(res.body.error).toBe("Admin access required");
      });

      it("returns 403 when the admin has no linked apartment (null apartment_id)", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([noApartment]);

        const res = await request(buildApp())
          .get("/admin/members")
          .set(AUTH_HEADER);

        expect(res.status).toBe(403);
        expect(res.body.error).toBe("Admin has no apartment");
      });

      it("returns 403 when the admin's apartment record row is missing entirely", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([]); // no row returned from apartment query

        const res = await request(buildApp())
          .get("/admin/members")
          .set(AUTH_HEADER);

        expect(res.status).toBe(403);
        expect(res.body.error).toBe("Admin has no apartment");
      });

    });

    // ── Database Errors ───────────────────────────────────────────────────────

    describe("Database error handling", () => {

      it("returns 500 when requireAdmin DB query throws", async () => {
        sql.mockRejectedValueOnce(new Error("DB timeout"));

        const res = await request(buildApp())
          .get("/admin/members")
          .set(AUTH_HEADER);

        expect(res.status).toBe(500);
        expect(res.body.error).toBe("Server error");
      });

      it("returns 500 when the apartment lookup query throws", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockRejectedValueOnce(new Error("Connection refused"));

        const res = await request(buildApp())
          .get("/admin/members")
          .set(AUTH_HEADER);

        expect(res.status).toBe(500);
        expect(res.body.error).toBe("Server error");
      });

      it("returns 500 when the member list query throws", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([adminApartment])
          .mockRejectedValueOnce(new Error("Query failed"));

        const res = await request(buildApp())
          .get("/admin/members")
          .set(AUTH_HEADER);

        expect(res.status).toBe(500);
        expect(res.body.error).toBe("Server error");
      });

      it("does not leak internal DB error messages to the client", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockRejectedValueOnce(new Error("relation 'users' does not exist"));

        const res = await request(buildApp())
          .get("/admin/members")
          .set(AUTH_HEADER);

        expect(res.body.error).not.toMatch(/relation|users|does not exist/i);
      });

    });

  });

  // ==========================================================================
  // DELETE /admin/members/:userId
  // ==========================================================================

  describe("DELETE /admin/members/:userId", () => {

    // ── Happy Path ────────────────────────────────────────────────────────────

    describe("Success cases", () => {

      it("removes a tenant and returns a success message", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])                              // requireAdmin
          .mockResolvedValueOnce([adminApartment])                           // admin's apartment
          .mockResolvedValueOnce([{ id: "uuid-tenant-001", role: "tenant" }]) // target user
          .mockResolvedValueOnce([]);                                        // UPDATE

        const res = await request(buildApp())
          .delete("/admin/members/uuid-tenant-001")
          .set(AUTH_HEADER);

        expect(res.status).toBe(200);
        expect(res.body.message).toBe("Member removed from apartment");
      });

      it("response body contains only the success message (no user data leaked)", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([adminApartment])
          .mockResolvedValueOnce([{ id: "uuid-tenant-001", role: "tenant" }])
          .mockResolvedValueOnce([]);

        const res = await request(buildApp())
          .delete("/admin/members/uuid-tenant-001")
          .set(AUTH_HEADER);

        expect(Object.keys(res.body)).toEqual(["message"]);
      });

    });

    // ── Authorization & Business Rule Failures ────────────────────────────────

    describe("Authorization and business rule failures", () => {

      it("returns 401 when no Authorization header is provided", async () => {
        const res = await request(buildApp())
          .delete("/admin/members/uuid-tenant-001");

        expect(res.status).toBe(401);
        expect(res.body.error).toBe("Access token required");
      });

      it("returns 403 when the JWT is invalid", async () => {
        jwt.verify.mockImplementationOnce((_t, _s, cb) =>
          cb(new Error("invalid signature"), null)
        );

        const res = await request(buildApp())
          .delete("/admin/members/uuid-tenant-001")
          .set("Authorization", "Bearer badtoken");

        expect(res.status).toBe(403);
        expect(res.body.error).toBe("Invalid or expired token");
      });

      it("returns 403 when a tenant tries to remove a member", async () => {
        sql.mockResolvedValueOnce([tenantRecord]);

        const res = await request(buildApp())
          .delete("/admin/members/uuid-tenant-001")
          .set(AUTH_HEADER);

        expect(res.status).toBe(403);
        expect(res.body.error).toBe("Admin access required");
      });

      it("returns 403 when the admin has no linked apartment", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([noApartment]);

        const res = await request(buildApp())
          .delete("/admin/members/uuid-tenant-001")
          .set(AUTH_HEADER);

        expect(res.status).toBe(403);
        expect(res.body.error).toBe("Admin has no apartment");
      });

      it("returns 403 when the admin's apartment record row is missing entirely", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([]); // no apartment row

        const res = await request(buildApp())
          .delete("/admin/members/uuid-tenant-001")
          .set(AUTH_HEADER);

        expect(res.status).toBe(403);
        expect(res.body.error).toBe("Admin has no apartment");
      });

      it("returns 404 when the target user is not found in the apartment", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([adminApartment])
          .mockResolvedValueOnce([]); // target not found

        const res = await request(buildApp())
          .delete("/admin/members/uuid-nonexistent")
          .set(AUTH_HEADER);

        expect(res.status).toBe(404);
        expect(res.body.error).toBe("User not found in this apartment");
      });

      it("returns 404 when the target userId belongs to a different apartment", async () => {
        // The SQL WHERE clause filters by apartment_id, so a different-apartment
        // user simply returns no rows — same 404 path
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([adminApartment])
          .mockResolvedValueOnce([]); // filtered out by apartment_id mismatch

        const res = await request(buildApp())
          .delete("/admin/members/uuid-other-apt")
          .set(AUTH_HEADER);

        expect(res.status).toBe(404);
        expect(res.body.error).toBe("User not found in this apartment");
      });

      it("returns 403 when the target user is another admin (cannot remove admins)", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([adminApartment])
          .mockResolvedValueOnce([{ id: "uuid-admin-002", role: "admin" }]);

        const res = await request(buildApp())
          .delete("/admin/members/uuid-admin-002")
          .set(AUTH_HEADER);

        expect(res.status).toBe(403);
        expect(res.body.error).toBe("Cannot remove another admin");
      });

      it("admin cannot remove themselves (self-removal blocked via apartment_id != self logic)", async () => {
        // The SQL excludes the requesting user via AND id != ${req.user.userId},
        // so self-targeting returns a 404 (not found in the filtered result set)
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([adminApartment])
          .mockResolvedValueOnce([]); // self is excluded by the query

        const res = await request(buildApp())
          .delete("/admin/members/uuid-admin-001") // same as the logged-in admin
          .set(AUTH_HEADER);

        expect(res.status).toBe(404);
        expect(res.body.error).toBe("User not found in this apartment");
      });

    });

    // ── Database Errors ───────────────────────────────────────────────────────

    describe("Database error handling", () => {

      it("returns 500 when requireAdmin DB query throws", async () => {
        sql.mockRejectedValueOnce(new Error("DB timeout"));

        const res = await request(buildApp())
          .delete("/admin/members/uuid-tenant-001")
          .set(AUTH_HEADER);

        expect(res.status).toBe(500);
        expect(res.body.error).toBe("Server error");
      });

      it("returns 500 when the admin apartment lookup throws", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockRejectedValueOnce(new Error("Connection refused"));

        const res = await request(buildApp())
          .delete("/admin/members/uuid-tenant-001")
          .set(AUTH_HEADER);

        expect(res.status).toBe(500);
        expect(res.body.error).toBe("Server error");
      });

      it("returns 500 when the target user lookup throws", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([adminApartment])
          .mockRejectedValueOnce(new Error("Query error"));

        const res = await request(buildApp())
          .delete("/admin/members/uuid-tenant-001")
          .set(AUTH_HEADER);

        expect(res.status).toBe(500);
        expect(res.body.error).toBe("Server error");
      });

      it("returns 500 when the UPDATE query throws", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockResolvedValueOnce([adminApartment])
          .mockResolvedValueOnce([{ id: "uuid-tenant-001", role: "tenant" }])
          .mockRejectedValueOnce(new Error("Update failed"));

        const res = await request(buildApp())
          .delete("/admin/members/uuid-tenant-001")
          .set(AUTH_HEADER);

        expect(res.status).toBe(500);
        expect(res.body.error).toBe("Server error");
      });

      it("does not leak internal DB error messages to the client", async () => {
        sql
          .mockResolvedValueOnce([adminRecord])
          .mockRejectedValueOnce(new Error("relation 'users' does not exist"));

        const res = await request(buildApp())
          .delete("/admin/members/uuid-tenant-001")
          .set(AUTH_HEADER);

        expect(res.body.error).not.toMatch(/relation|users|does not exist/i);
      });

    });

  });

});
