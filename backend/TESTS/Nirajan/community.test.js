const request = require("supertest");
const express = require("express");

// ---------------------------------------------------------------------------
// Minimal inline app — replace with require("../../app") once app.js is ready.
//
// buildApp returns { app, users, communities } so tests can inspect in-memory
// state after requests (simulating TC-03.3 DB verification).
// ---------------------------------------------------------------------------

function buildApp(usersOverride = {}, communitiesOverride = {}) {
  const app = express();
  app.use(express.json());

  // Deep copies prevent state leaking between tests
  const users       = JSON.parse(JSON.stringify(usersOverride));
  const communities = JSON.parse(JSON.stringify(communitiesOverride));

  function isGuestAccessValid(guestExpiresAt) {
    if (!guestExpiresAt) return false;
    return new Date() < new Date(guestExpiresAt);
  }

  // ── GET /communities ──────────────────────────────────────────────────────
  app.get("/communities", (_req, res) => {
    return res.status(200).json(Object.values(communities));
  });

  // ── POST /communities/:communityId/join ───────────────────────────────────
  app.post("/communities/:communityId/join", (req, res) => {
    const { communityId } = req.params;
    const { userId }      = req.body;

    const community = communities[communityId];
    if (!community) return res.status(404).json({ error: "Community not found" });

    const user = users[userId];
    if (!user) return res.status(404).json({ error: "User not found" });

    // TC-03.2: user already belongs to a community
    if (user.communityId) {
      return res.status(400).json({ error: "You are already a member of a community" });
    }

    if (user.role === "outsider") {
      return res.status(403).json({ error: "Access denied: not a member or valid guest" });
    }

    if (user.role === "guest") {
      if (!isGuestAccessValid(user.guestExpiresAt)) {
        return res.status(403).json({ error: "Guest access expired or not granted" });
      }
      // Update state so TC-03.3 can verify it
      user.communityId = communityId;
      if (!community.members.includes(userId)) community.members.push(userId);
      return res.status(200).json({
        message:   "Joined successfully",
        access:    "temporary",
        expiresAt: user.guestExpiresAt,
      });
    }

    if (user.role === "member") {
      // Update state so TC-03.3 can verify it
      user.communityId = communityId;
      if (!community.members.includes(userId)) community.members.push(userId);
      return res.status(200).json({ message: "Joined successfully", access: "permanent" });
    }

    return res.status(403).json({ error: "Access denied: not a member or valid guest" });
  });

  // Expose mutable state so tests can inspect it after requests (TC-03.3)
  return { app, users, communities };
}

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const ONE_WEEK_FROM_NOW = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const ONE_WEEK_AGO      = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

const BASE_USERS = {
  member1:   { id: "member1",   name: "Alice",   role: "member"   },
  outsider1: { id: "outsider1", name: "Bob",     role: "outsider" },
  guest1:    { id: "guest1",    name: "Charlie", role: "guest", guestExpiresAt: ONE_WEEK_FROM_NOW },
  guestOld:  { id: "guestOld",  name: "Dave",    role: "guest", guestExpiresAt: ONE_WEEK_AGO    },
  alreadyIn: { id: "alreadyIn", name: "Eve",     role: "member",  communityId: "c1" },
};

const BASE_COMMUNITIES = {
  c1: { id: "c1", name: "Austin Neighbors",    members: ["alreadyIn"] },
  c2: { id: "c2", name: "San Marcos Local",    members: []            },
  c3: { id: "c3", name: "Kyle & Buda Connect", members: []            },
};

// ---------------------------------------------------------------------------
// TC-03.1 — Select and join an available community
// Covers: GET /communities (browse), then POST /join (join)
// ---------------------------------------------------------------------------
describe("TC-03.1 – Browse communities and join one", () => {
  let app, communities;

  beforeEach(() => {
    ({ app, communities } = buildApp(BASE_USERS, BASE_COMMUNITIES));
  });

  it("GET /communities returns all available communities", async () => {
    const res = await request(app).get("/communities");

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(3);

    const names = res.body.map((c) => c.name);
    expect(names).toContain("Austin Neighbors");
    expect(names).toContain("San Marcos Local");
    expect(names).toContain("Kyle & Buda Connect");
  });

  it("a registered member can join a community from the list and receives 200", async () => {
    const res = await request(app)
      .post("/communities/c2/join")
      .send({ userId: "member1" });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Joined successfully");
    expect(res.body.access).toBe("permanent");
  });

  it("a guest with a valid window can join a community from the list and receives 200", async () => {
    const res = await request(app)
      .post("/communities/c2/join")
      .send({ userId: "guest1" });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Joined successfully");
    expect(res.body.access).toBe("temporary");
    expect(new Date(res.body.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });
});

// ---------------------------------------------------------------------------
// TC-03.2 — Attempt to join a second community while already in one
// The backend must return 400 and show an error.
// ---------------------------------------------------------------------------
describe("TC-03.2 – Cannot join a second community while already in one", () => {
  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS, BASE_COMMUNITIES));
  });

  it("returns 400 when user tries to join a community they already belong to", async () => {
    const res = await request(app)
      .post("/communities/c1/join")
      .send({ userId: "alreadyIn" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already a member/i);
  });

  it("returns 400 when user tries to join a DIFFERENT community while already in one", async () => {
    const res = await request(app)
      .post("/communities/c2/join")
      .send({ userId: "alreadyIn" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already a member/i);
  });

  it("returns 400 on the second join attempt even after a successful first join", async () => {
    // First join succeeds
    await request(app).post("/communities/c2/join").send({ userId: "member1" });

    // Second join must be rejected
    const res = await request(app)
      .post("/communities/c3/join")
      .send({ userId: "member1" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/already a member/i);
  });
});

// ---------------------------------------------------------------------------
// TC-03.3 — Verify that the user record and community membership update
//            correctly after joining (simulates DB verification)
//
// Note: In the real app this would be confirmed by querying the PostgreSQL DB
// (users.community_id and join_history). Here we verify the in-memory state
// that the mock maintains, which mirrors the same logic.
// ---------------------------------------------------------------------------
describe("TC-03.3 – User record and community membership update after joining", () => {
  let app, users, communities;

  beforeEach(() => {
    ({ app, users, communities } = buildApp(BASE_USERS, BASE_COMMUNITIES));
  });

  it("user's communityId is set to the joined community after a successful join", async () => {
    await request(app).post("/communities/c2/join").send({ userId: "member1" });

    expect(users["member1"].communityId).toBe("c2");
  });

  it("the joined community's members list includes the user after a successful join", async () => {
    await request(app).post("/communities/c2/join").send({ userId: "member1" });

    expect(communities["c2"].members).toContain("member1");
  });

  it("a guest's communityId is set correctly after a successful temporary join", async () => {
    await request(app).post("/communities/c2/join").send({ userId: "guest1" });

    expect(users["guest1"].communityId).toBe("c2");
    expect(communities["c2"].members).toContain("guest1");
  });

  it("a failed join attempt does NOT alter the user's communityId", async () => {
    await request(app).post("/communities/c2/join").send({ userId: "outsider1" });

    expect(users["outsider1"].communityId).toBeUndefined();
    expect(communities["c2"].members).not.toContain("outsider1");
  });
});

// ---------------------------------------------------------------------------
// TC-03.4 — Restart app, community membership persists
//
// This is a MOBILE / FRONTEND persistence test, not a backend unit test.
// The backend is stateless — it reads from the database on every request, so
// a server restart has no effect on persisted data. TC-03.4 should be verified
// by the frontend team (AsyncStorage or equivalent) and by a DB integration
// test that confirms the users.community_id row survives between connections.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Additional edge cases — role-based access and error handling
// ---------------------------------------------------------------------------
describe("Role-based access control", () => {
  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS, BASE_COMMUNITIES));
  });

  it("returns 403 when an outsider tries to join", async () => {
    const res = await request(app)
      .post("/communities/c1/join")
      .send({ userId: "outsider1" });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/access denied/i);
  });

  it("returns 403 when a guest's access window has expired", async () => {
    const res = await request(app)
      .post("/communities/c1/join")
      .send({ userId: "guestOld" });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/expired/i);
  });
});

describe("Error handling — not found", () => {
  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS, BASE_COMMUNITIES));
  });

  it("returns 404 when the community does not exist", async () => {
    const res = await request(app)
      .post("/communities/nonexistent/join")
      .send({ userId: "member1" });

    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/community not found/i);
  });

  it("returns 404 when the user does not exist", async () => {
    const res = await request(app)
      .post("/communities/c1/join")
      .send({ userId: "ghost_user" });

    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/user not found/i);
  });
});
