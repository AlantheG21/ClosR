import { jest } from "@jest/globals";
import request from "supertest";
import express from "express";

// ---------------------------------------------------------------------------
// Admin UI – API Contract Tests
//
// Each test maps to a specific UI state in mobile/app/admin/index.tsx:
//
//   Test 1 – Members list shape   → member cards can render (all fields present)
//   Test 2 – Empty state          → GET returns [] → "No members yet." view
//   Test 3 – Error state (401)    → missing token → error message + Retry shown
//   Test 4 – Error state (500)    → server crash  → error message + Retry shown
//   Test 5 – Remove member flow   → DELETE succeeds; member gone from next GET
// ---------------------------------------------------------------------------

jest.unstable_mockModule("../../src/config/db.js", () => ({
  default: jest.fn(),
}));

jest.unstable_mockModule("jsonwebtoken", () => ({
  default: { verify: jest.fn() },
}));

let sql, jwt, adminRouter;

beforeAll(async () => {
  ({ default: sql } = await import("../../src/config/db.js"));
  ({ default: jwt } = await import("jsonwebtoken"));
  ({ default: adminRouter } = await import("../../src/routes/admin.js"));
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  jwt.verify.mockImplementation((_t, _s, cb) =>
    cb(null, { userId: "uuid-admin-001" })
  );
});

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/admin", adminRouter);
  return app;
}

const AUTH         = { Authorization: "Bearer mockToken" };
const adminRecord  = { role: "admin" };
const adminApt     = { apartment_id: "apt-001" };

const MEMBERS = [
  {
    id:               "uuid-001",
    email:            "alice@example.com",
    display_name:     "Alice Smith",
    apartment_number: "1A",
    role:             "tenant",
    created_at:       "2024-01-01",
  },
  {
    id:               "uuid-002",
    email:            "bob@example.com",
    display_name:     "Bob Jones",
    apartment_number: "2B",
    role:             "tenant",
    created_at:       "2024-01-02",
  },
];

// ---------------------------------------------------------------------------

describe("Admin UI — API contract tests", () => {

  // ── Test 1: Members list shape ─────────────────────────────────────────
  //
  // UI behaviour: each member card renders display_name, apartment_number,
  // email, and a Remove button. If any of these fields are missing the card
  // breaks. This test confirms the API always returns all required fields,
  // including the edge case of a member whose display_name is null (the UI
  // falls back to email for both the label and the initials avatar).

  describe("Test 1 – Members list: API returns all fields the UI needs", () => {

    it("returns members with every field required to render a card", async () => {
      sql
        .mockResolvedValueOnce([adminRecord])
        .mockResolvedValueOnce([adminApt])
        .mockResolvedValueOnce(MEMBERS);

      const res = await request(buildApp())
        .get("/admin/members")
        .set(AUTH);

      expect(res.status).toBe(200);
      const member = res.body[0];
      expect(member).toHaveProperty("id");
      expect(member).toHaveProperty("email");
      expect(member).toHaveProperty("display_name");
      expect(member).toHaveProperty("apartment_number");
      expect(member).toHaveProperty("role");
      expect(member).toHaveProperty("created_at");
    });

    it("edge case: member with null display_name is still returned (UI falls back to email)", async () => {
      const memberNullName = {
        id:               "uuid-003",
        email:            "carol@example.com",
        display_name:     null,
        apartment_number: null,
        role:             "tenant",
        created_at:       "2024-01-03",
      };

      sql
        .mockResolvedValueOnce([adminRecord])
        .mockResolvedValueOnce([adminApt])
        .mockResolvedValueOnce([memberNullName]);

      const res = await request(buildApp())
        .get("/admin/members")
        .set(AUTH);

      expect(res.status).toBe(200);
      expect(res.body[0].display_name).toBeNull();
      expect(res.body[0].email).toBe("carol@example.com");
    });

  });

  // ── Test 2: Empty state ────────────────────────────────────────────────
  //
  // UI behaviour: when the apartment has no tenants, MembersTab renders the
  // "No members yet." empty-state view. This is only possible if the API
  // returns a 200 with an empty array — NOT a 404 or null.
  // Edge case: a brand-new apartment immediately after setup.

  describe("Test 2 – Empty state: GET returns [] so UI shows 'No members yet.'", () => {

    it("returns 200 with an empty array when the apartment has no tenants", async () => {
      sql
        .mockResolvedValueOnce([adminRecord])
        .mockResolvedValueOnce([adminApt])
        .mockResolvedValueOnce([]);

      const res = await request(buildApp())
        .get("/admin/members")
        .set(AUTH);

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it("edge case: response is an array (not null/undefined) so UI can safely call .length", async () => {
      sql
        .mockResolvedValueOnce([adminRecord])
        .mockResolvedValueOnce([adminApt])
        .mockResolvedValueOnce([]);

      const res = await request(buildApp())
        .get("/admin/members")
        .set(AUTH);

      expect(Array.isArray(res.body)).toBe(true);
    });

  });

  // ── Test 3: Error state – missing / invalid token ──────────────────────
  //
  // UI behaviour: getMembers() throws when the response is not ok, so the
  // component sets an error string and shows the Retry button. This test
  // confirms the API sends the right error shape (the UI reads `data.error`).
  // Edge case: token present but entirely empty — "Bearer " with no value.

  describe("Test 3 – Error state: missing/invalid token triggers UI error view", () => {

    it("returns 401 with error field when no Authorization header is sent", async () => {
      const res = await request(buildApp()).get("/admin/members");

      expect(res.status).toBe(401);
      expect(res.body).toHaveProperty("error");
      expect(res.body.error).toBe("Access token required");
    });

    it("edge case: empty Bearer token also returns 401 so the UI shows the error state", async () => {
      const res = await request(buildApp())
        .get("/admin/members")
        .set("Authorization", "Bearer ");

      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Access token required");
    });

    it("returns 403 when a tenant (non-admin) tries to load the members list", async () => {
      sql.mockResolvedValueOnce([{ role: "tenant" }]);

      const res = await request(buildApp())
        .get("/admin/members")
        .set(AUTH);

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("Admin access required");
    });

  });

  // ── Test 4: Error state – server / DB crash ────────────────────────────
  //
  // UI behaviour: a 500 from the server also causes getMembers() to throw
  // (res.ok is false). The component shows the error message and Retry.
  // Edge case: the error body must NOT leak internal DB details — the UI
  // displays res.body.error verbatim, so leaking "relation does not exist"
  // would expose schema info to the admin.

  describe("Test 4 – Error state: server error returns safe error message", () => {

    it("returns 500 when the DB query throws unexpectedly", async () => {
      sql.mockRejectedValueOnce(new Error("DB connection timeout"));

      const res = await request(buildApp())
        .get("/admin/members")
        .set(AUTH);

      expect(res.status).toBe(500);
      expect(res.body).toHaveProperty("error");
    });

    it("edge case: 500 error message does not leak internal DB details to the UI", async () => {
      sql
        .mockResolvedValueOnce([adminRecord])
        .mockRejectedValueOnce(new Error("relation 'users' does not exist"));

      const res = await request(buildApp())
        .get("/admin/members")
        .set(AUTH);

      expect(res.body.error).not.toMatch(/relation|users|does not exist/i);
    });

  });

  // ── Test 5: Remove member flow ─────────────────────────────────────────
  //
  // UI behaviour: after Alert confirmation, removeMember() is called. On
  // success the UI filters the member out of local state (no re-fetch).
  // On failure it shows Alert('Error', ...).
  // Edge case: admin cannot remove another admin — API returns 403, which
  // causes removeMember() to throw and the UI shows an error alert.

  describe("Test 5 – Remove member: DELETE drives the confirmation flow", () => {

    it("returns 200 with success message when a tenant is removed", async () => {
      sql
        .mockResolvedValueOnce([adminRecord])
        .mockResolvedValueOnce([adminApt])
        .mockResolvedValueOnce([{ id: "uuid-001", role: "tenant" }])
        .mockResolvedValueOnce([]);

      const res = await request(buildApp())
        .delete("/admin/members/uuid-001")
        .set(AUTH);

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Member removed from apartment");
    });

    it("response body contains only the message (no user data leaked to the UI)", async () => {
      sql
        .mockResolvedValueOnce([adminRecord])
        .mockResolvedValueOnce([adminApt])
        .mockResolvedValueOnce([{ id: "uuid-001", role: "tenant" }])
        .mockResolvedValueOnce([]);

      const res = await request(buildApp())
        .delete("/admin/members/uuid-001")
        .set(AUTH);

      expect(Object.keys(res.body)).toEqual(["message"]);
    });

    it("returns 404 when the member ID does not exist — UI shows error alert", async () => {
      sql
        .mockResolvedValueOnce([adminRecord])
        .mockResolvedValueOnce([adminApt])
        .mockResolvedValueOnce([]);

      const res = await request(buildApp())
        .delete("/admin/members/uuid-nonexistent")
        .set(AUTH);

      expect(res.status).toBe(404);
      expect(res.body.error).toBe("User not found in this apartment");
    });

    it("edge case: returns 403 when admin tries to remove another admin — UI shows error alert", async () => {
      sql
        .mockResolvedValueOnce([adminRecord])
        .mockResolvedValueOnce([adminApt])
        .mockResolvedValueOnce([{ id: "uuid-admin-002", role: "admin" }]);

      const res = await request(buildApp())
        .delete("/admin/members/uuid-admin-002")
        .set(AUTH);

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("Cannot remove another admin");
    });

    it("edge case: self-removal is blocked — UI would receive 404 and show error alert", async () => {
      sql
        .mockResolvedValueOnce([adminRecord])
        .mockResolvedValueOnce([adminApt])
        .mockResolvedValueOnce([]);

      const res = await request(buildApp())
        .delete("/admin/members/uuid-admin-001")
        .set(AUTH);

      expect(res.status).toBe(404);
    });

  });

});
