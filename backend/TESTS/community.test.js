const request = require("supertest");
const express = require("express");

// ---------------------------------------------------------------------------
// Minimal inline app — replace with require("../app") once app.js is ready
// ---------------------------------------------------------------------------

function buildApp(usersOverride = {}, communitiesOverride = {}) {
  const app = express();
  app.use(express.json());

  // Deep-clone so each test suite gets isolated state
  const users = JSON.parse(JSON.stringify(usersOverride));
  const communities = JSON.parse(JSON.stringify(communitiesOverride));

  function isGuestAccessValid(guestExpiresAt) {
    if (!guestExpiresAt) return false;
    return new Date() < new Date(guestExpiresAt);
  }

  app.post("/communities/:communityId/join", (req, res) => {
    const { communityId } = req.params;
    const { userId } = req.body;

    const community = communities[communityId];
    if (!community) return res.status(404).json({ error: "Community not found" });

    const user = users[userId];
    if (!user) return res.status(404).json({ error: "User not found" });

    if (user.role === "member") {
      if (!community.members.includes(userId)) community.members.push(userId);
      return res.status(200).json({ message: "Joined successfully", access: "permanent" });
    }

    if (user.role === "guest") {
      if (!isGuestAccessValid(user.guestExpiresAt)) {
        return res.status(403).json({ error: "Guest access expired or not granted" });
      }
      if (!community.members.includes(userId)) community.members.push(userId);
      return res.status(200).json({
        message: "Joined successfully",
        access: "temporary",
        expiresAt: user.guestExpiresAt,
      });
    }

    return res.status(403).json({ error: "Access denied: not a member or valid guest" });
  });

  return app;
}

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const ONE_WEEK_FROM_NOW = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const ONE_WEEK_AGO     = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

const BASE_USERS = {
  member1:  { id: "member1",  name: "Alice",   role: "member" },
  outsider1:{ id: "outsider1",name: "Bob",     role: "outsider" },
  guest1:   { id: "guest1",   name: "Charlie", role: "guest", guestExpiresAt: ONE_WEEK_FROM_NOW },
  guestOld: { id: "guestOld", name: "Dave",    role: "guest", guestExpiresAt: ONE_WEEK_AGO },
};

const BASE_COMMUNITIES = {
  c1: { id: "c1", name: "Closr Dev", members: [] },
};

// ---------------------------------------------------------------------------
// Test Suite
// ---------------------------------------------------------------------------

describe("POST /communities/:communityId/join", () => {

  // ── Case 1: Member joins ──────────────────────────────────────────────────
  describe("Case 1 – Member joins the community", () => {
    let app;
    beforeEach(() => {
      app = buildApp(BASE_USERS, BASE_COMMUNITIES);
    });

    it("returns 200 and permanent access when a registered member joins", async () => {
      const res = await request(app)
        .post("/communities/c1/join")
        .send({ userId: "member1" });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Joined successfully");
      expect(res.body.access).toBe("permanent");
    });
  });

  // ── Case 2: Non-member / outsider is rejected ─────────────────────────────
  describe("Case 2 – Outsider is rejected", () => {
    let app;
    beforeEach(() => {
      app = buildApp(BASE_USERS, BASE_COMMUNITIES);
    });

    it("returns 403 when a user with no membership tries to join", async () => {
      const res = await request(app)
        .post("/communities/c1/join")
        .send({ userId: "outsider1" });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/access denied/i);
    });
  });

  // ── Case 3: Guest with valid 1-week temporary access ──────────────────────
  describe("Case 3 – Guest with valid temporary access", () => {
    let app;
    beforeEach(() => {
      app = buildApp(BASE_USERS, BASE_COMMUNITIES);
    });

    it("returns 200 and temporary access when a guest's 1-week window is still open", async () => {
      const res = await request(app)
        .post("/communities/c1/join")
        .send({ userId: "guest1" });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe("Joined successfully");
      expect(res.body.access).toBe("temporary");
      expect(new Date(res.body.expiresAt).getTime()).toBeGreaterThan(Date.now());
    });

    it("returns 403 when a guest's 1-week access has expired", async () => {
      const res = await request(app)
        .post("/communities/c1/join")
        .send({ userId: "guestOld" });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/expired/i);
    });
  });

});
