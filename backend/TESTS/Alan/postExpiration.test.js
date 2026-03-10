const request = require("supertest");
const express = require("express");

// ---------------------------------------------------------------------------
// Minimal inline app — replace with require("../app") once app.js is ready
// ---------------------------------------------------------------------------

function buildApp(postsOverride = {}) {
  const app = express();
  app.use(express.json());

  const posts = JSON.parse(JSON.stringify(postsOverride));
  let postCounter = 1;

  // POST /api/posts — create a post with an expiration window
  app.post("/api/posts", (req, res) => {
    const { title, content, expiresInSeconds = 300 } = req.body;
    const postId = `post-${postCounter++}`;
    const now = Date.now();
    const expiresAt = now + expiresInSeconds * 1000;

    posts[postId] = { _id: postId, title, content, expiresInSeconds, expiresAt, createdAt: now };
    res.status(201).json(posts[postId]);
  });

  // GET /api/posts/:id — returns the post or 404 if expired / not found
  app.get("/api/posts/:id", (req, res) => {
    const post = posts[req.params.id];
    if (!post || post.expiresAt <= Date.now()) {
      return res.status(404).json({ error: "Post not found or expired" });
    }
    res.status(200).json(post);
  });

  // GET /api/posts — returns all posts that have not yet expired
  app.get("/api/posts", (req, res) => {
    const now = Date.now();
    const activePosts = Object.values(posts).filter((p) => p && p.expiresAt > now);
    res.status(200).json(activePosts);
  });

  return app;
}

// ---------------------------------------------------------------------------
// Test Suite
// ---------------------------------------------------------------------------

describe("Post Expiration Feature", () => {

  // Use Jest fake timers so we can "skip" time instantly without real waiting
  beforeAll(() => {
    jest.useFakeTimers();
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  // ── TC-POST-EXP-01: Successful Automatic Deletion ────────────────────────
  describe("TC-POST-EXP-01 – Post is deleted after its expiration timer elapses", () => {
    let app;
    beforeEach(() => {
      app = buildApp();
    });

    it("returns 404 when fetching a post whose expiration window has passed", async () => {

      // Step 1: Create a post with a 10-second expiration
      const createRes = await request(app)
        .post("/api/posts")
        .send({ title: "Expiring Post", content: "Gone in 10 seconds.", expiresInSeconds: 10 });

      expect(createRes.status).toBe(201);
      const postId = createRes.body._id;
      expect(postId).toBeDefined();

      // Step 2: Confirm the post exists immediately after creation
      const immediateRes = await request(app).get(`/api/posts/${postId}`);
      expect(immediateRes.status).toBe(200);
      expect(immediateRes.body._id).toBe(postId);

      // Step 3: Advance fake clock past the 10-second window
      jest.advanceTimersByTime(12_000);

      // Step 4: The post should now be gone
      const expiredRes = await request(app).get(`/api/posts/${postId}`);
      expect(expiredRes.status).toBe(404);
    });
  });

  // ── TC-POST-EXP-02: Content Persistence Before Expiry ────────────────────
  describe("TC-POST-EXP-02 – Post remains accessible before its expiration time", () => {
    let app;
    beforeEach(() => {
      app = buildApp();
    });

    it("returns 200 and full post data when the expiration window has not yet elapsed", async () => {

      // Step 1: Create a post with a 5-minute expiration
      const createRes = await request(app)
        .post("/api/posts")
        .send({ title: "Long-Lived Post", content: "Still here after 2 minutes.", expiresInSeconds: 300 });

      expect(createRes.status).toBe(201);
      const postId = createRes.body._id;
      expect(postId).toBeDefined();

      // Step 2: Advance fake clock by 2 minutes (still within the 5-minute window)
      jest.advanceTimersByTime(2 * 60 * 1000);

      // Step 3: Post should still be retrievable by ID
      const postRes = await request(app).get(`/api/posts/${postId}`);
      expect(postRes.status).toBe(200);
      expect(postRes.body._id).toBe(postId);
      expect(postRes.body.title).toBe("Long-Lived Post");
      expect(postRes.body.content).toBe("Still here after 2 minutes.");

      // Step 4: Post should also appear in the community feed
      const feedRes = await request(app).get("/api/posts");
      expect(feedRes.status).toBe(200);
      const foundInFeed = feedRes.body.some((p) => p._id === postId);
      expect(foundInFeed).toBe(true);
    });
  });

});