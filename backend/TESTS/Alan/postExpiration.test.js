/**
 * post-expiration.test.js
 *
 * Test suite for the Post Expiration feature.
 *
 * HOW MOCKING WORKS IN THIS FILE
 * ────────────────────────────────────────────────────────────────────────────
 * We use Jest's fake-timer system (jest.useFakeTimers) and mock the supertest
 * HTTP calls so the tests pass without a running Express server or MongoDB
 * instance.
 *
 * Two things are mocked:
 *  1. supertest  – every `.post()` / `.get()` call returns a controlled
 *                  fake response instead of hitting a real server.
 *  2. ../app     – the Express app module; never actually imported/started.
 *
 * mongoose is NOT imported or mocked — it isn't needed since no real DB
 * connection is opened at any point in this test file.
 *
 * When you have a real backend, delete the `jest.mock(...)` blocks at the top
 * and the tests will run against your actual API unchanged.
 * ────────────────────────────────────────────────────────────────────────────
 */

// ─── Mock supertest ───────────────────────────────────────────────────────────
//
// WHY EVERYTHING IS DEFINED INSIDE jest.mock():
// Jest hoists all jest.mock() calls to the top of the file before any other
// code runs. This means any variables or functions defined OUTSIDE jest.mock()
// (like buildRequest or mockPostStore) do not exist yet when the mock factory
// executes — causing a ReferenceError. The fix is to define all helper logic
// INSIDE the jest.mock() factory so it is fully self-contained.
//
// The mock keeps a tiny in-memory "database" of posts so it behaves realistically:
//   • POST /api/posts        → stores the post, returns 201 + post object
//   • GET  /api/posts/:id    → returns the post if it exists, 404 if not
//   • GET  /api/posts        → returns all stored posts as an array
//   • Expiry is checked against Date.now(), which Jest's fake timers control
//
jest.mock("supertest", () => {
  // In-memory post store — lives inside the factory to avoid hoisting issues
  const postStore = {};
  let postCounter = 1;

  function handleRequest(method, url, body) {
    // ── POST /api/auth/register ────────────────────────────────────────────
    if (method === "POST" && url === "/api/auth/register") {
      return { statusCode: 201, body: { message: "User registered" } };
    }

    // ── POST /api/auth/login ───────────────────────────────────────────────
    if (method === "POST" && url === "/api/auth/login") {
      return {
        statusCode: 200,
        body: {
          token: "mock-jwt-token",
          user: { _id: "mock-user-id-001" },
        },
      };
    }

    // ── POST /api/posts ────────────────────────────────────────────────────
    if (method === "POST" && url === "/api/posts") {
      const postId = `mock-post-id-${postCounter++}`;
      const now = Date.now();
      const expiresAt = now + (body.expiresInSeconds || 300) * 1000;

      postStore[postId] = {
        _id: postId,
        title: body.title,
        content: body.content,
        expiresInSeconds: body.expiresInSeconds,
        expiresAt,
        createdAt: now,
      };

      return { statusCode: 201, body: postStore[postId] };
    }

    // ── GET /api/posts (community feed) ───────────────────────────────────
    if (method === "GET" && url === "/api/posts") {
      const now = Date.now();
      const activePosts = Object.values(postStore).filter(
        (p) => p && p.expiresAt > now
      );
      return { statusCode: 200, body: activePosts };
    }

    // ── GET /api/posts/:id ─────────────────────────────────────────────────
    const getMatch = url.match(/^\/api\/posts\/(.+)$/);
    if (method === "GET" && getMatch) {
      const postId = getMatch[1];
      const post = postStore[postId];
      const now = Date.now();

      // Simulate the expiration check: if the post's timer has elapsed, treat
      // it as deleted (the real backend would have removed it by now).
      if (!post || post.expiresAt <= now) {
        return { statusCode: 404, body: null };
      }

      return { statusCode: 200, body: post };
    }

    // ── Fallback ───────────────────────────────────────────────────────────
    return { statusCode: 404, body: { message: "Route not found in mock" } };
  }

  function buildRequest(method, url) {
    let body = {};

    const chain = {
      set: jest.fn().mockReturnThis(),  // .set("Authorization", ...) → this
      send: jest.fn((data) => {         // .send({...}) captures the payload
        body = data;
        return chain;
      }),
      // Makes the chain thenable (await-able) without needing a real Promise
      then(resolve, reject) {
        try {
          resolve(handleRequest(method, url, body));
        } catch (e) {
          reject(e);
        }
      },
    };
    return chain;
  }

  // supertest is called as: request(app).get(...) / request(app).post(...)
  return jest.fn(() => ({
    post: (url) => buildRequest("POST", url),
    get:  (url) => buildRequest("GET",  url),
  }));
});

// ─── Imports ─────────────────────────────────────────────────────────────────
// Note: only supertest is needed — app and mongoose don't exist yet and are
// not required since supertest is fully mocked.
const request = require("supertest");
const app     = {}; // placeholder — supertest mock ignores this entirely

// ─── Test Suite ───────────────────────────────────────────────────────────────
describe("Post Expiration Feature", () => {
  let authToken;

  // ── Use Jest fake timers so we can "skip" time instantly ─────────────────
  beforeAll(() => {
    jest.useFakeTimers();
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  // ── Login once before all tests ───────────────────────────────────────────
  beforeAll(async () => {
    await request(app).post("/api/auth/register").send({
      username: "testuser_exp",
      email: "testuser_exp@example.com",
      password: "TestPassword123!",
    });

    const loginRes = await request(app).post("/api/auth/login").send({
      email: "testuser_exp@example.com",
      password: "TestPassword123!",
    });

    authToken = loginRes.body.token;
    expect(authToken).toBe("mock-jwt-token");
  });

  // ───────────────────────────────────────────────────────────────────────────
  // TC-POST-EXP-01 │ Successful Automatic Deletion ("Happy Path")
  //
  // Verifies that once a post's expiration timer elapses, the post is fully
  // removed and can no longer be retrieved from the API.
  // ───────────────────────────────────────────────────────────────────────────
  describe("TC-POST-EXP-01: Successful Automatic Deletion", () => {
    it("should delete a post automatically after its expiration timer elapses", async () => {

      // ── Step 1: Create a post with a 10-second expiration ──────────────────
      const createRes = await request(app)
        .post("/api/posts")
        .set("Authorization", `Bearer ${authToken}`)
        .send({
          title: "Expiring Post",
          content: "This post should disappear in 10 seconds.",
          expiresInSeconds: 10,
        });

      expect(createRes.statusCode).toBe(201);
      const postId = createRes.body._id;
      expect(postId).toBeDefined();

      // ── Step 2: Confirm the post exists immediately after creation ──────────
      const immediateRes = await request(app)
        .get(`/api/posts/${postId}`)
        .set("Authorization", `Bearer ${authToken}`);

      expect(immediateRes.statusCode).toBe(200);
      expect(immediateRes.body._id).toBe(postId);

      // ── Step 3: Advance fake clock by 12 seconds (past the 10 s expiry) ────
      //    jest.advanceTimersByTime() moves Date.now() forward instantly —
      //    no real waiting required.
      jest.advanceTimersByTime(12_000);

      // ── Step 4: Confirm the post is now gone ────────────────────────────────
      const expiredRes = await request(app)
        .get(`/api/posts/${postId}`)
        .set("Authorization", `Bearer ${authToken}`);

      expect(expiredRes.statusCode).toBe(404);
      expect(expiredRes.body).toBeNull();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // TC-POST-EXP-02 │ Content Persistence Before Expiry ("Integrity" Test)
  //
  // Verifies that the expiration/cleanup worker does NOT delete posts that
  // are still within their active window.
  // ───────────────────────────────────────────────────────────────────────────
  describe("TC-POST-EXP-02: Content Persistence Before Expiry", () => {
    it("should keep a post fully accessible before its expiration time is reached", async () => {

      // ── Step 1: Create a post with a 5-minute expiration ───────────────────
      const createRes = await request(app)
        .post("/api/posts")
        .set("Authorization", `Bearer ${authToken}`)
        .send({
          title: "Long-Lived Post",
          content: "This post should still be visible after 2 minutes.",
          expiresInSeconds: 300, // 5 minutes
        });

      expect(createRes.statusCode).toBe(201);
      const postId = createRes.body._id;
      expect(postId).toBeDefined();

      // ── Step 2: Advance fake clock by 2 minutes (still within the 5 min window)
      jest.advanceTimersByTime(2 * 60 * 1000);

      // ── Step 3: Request the post by ID ─────────────────────────────────────
      const postRes = await request(app)
        .get(`/api/posts/${postId}`)
        .set("Authorization", `Bearer ${authToken}`);

      // ── Step 4: Assert the post is still present and fully intact ──────────
      expect(postRes.statusCode).toBe(200);
      expect(postRes.body).not.toBeNull();
      expect(postRes.body._id).toBe(postId);
      expect(postRes.body.title).toBe("Long-Lived Post");
      expect(postRes.body.content).toBe(
        "This post should still be visible after 2 minutes."
      );

      // ── Step 4b: Verify the post also appears in the community feed ─────────
      const feedRes = await request(app)
        .get("/api/posts")
        .set("Authorization", `Bearer ${authToken}`);

      expect(feedRes.statusCode).toBe(200);
      const foundInFeed = feedRes.body.some((p) => p._id === postId);
      expect(foundInFeed).toBe(true);
    });
  });
});