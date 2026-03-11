const request = require("supertest");
const express = require("express");
const multer  = require("multer");

// ---------------------------------------------------------------------------
// Minimal inline app — replace with require("../../app") once app.js is ready.
//
// Uses multer memory storage so no actual files are written during tests.
// Auth is simulated via an x-user-id header instead of a real JWT.
//
// buildApp returns { app, posts, users } so tests can inspect in-memory
// state after requests (simulating TC-05.4 DB verification).
// ---------------------------------------------------------------------------

function buildApp(usersOverride = {}, postsOverride = {}) {
  const app = express();

  // Deep copies prevent state leaking between tests
  const users = JSON.parse(JSON.stringify(usersOverride));
  const posts = JSON.parse(JSON.stringify(postsOverride));
  let postCounter = 1;

  // ── Simulated JWT middleware ──────────────────────────────────────────────
  // Real app uses jsonwebtoken; here we read user ID from a header for simplicity.
  const fakeAuth = (req, res, next) => {
    const userId = req.headers["x-user-id"];
    if (!userId || !users[userId]) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    req.user = { id: userId };
    next();
  };

  // ── Multer (memory storage — no disk writes during tests) ─────────────────
  const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png"]);

  const upload = multer({
    storage: multer.memoryStorage(),
    fileFilter: (_req, file, cb) => {
      if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error("Only jpg and png images are allowed"), false);
      }
    },
  });

  app.use(fakeAuth);

  // ── POST /posts ───────────────────────────────────────────────────────────
  // Multer is invoked manually so its file-type errors can be caught and
  // returned as 400 instead of falling through to the default 500 handler.
  app.post("/posts", (req, res) => {
    upload.single("image")(req, res, (uploadErr) => {
      if (uploadErr) {
        return res.status(400).json({ error: uploadErr.message });
      }

      const { content, expiresInHours } = req.body;
      const userId = req.user.id;
      const user   = users[userId];

      // Validate content (TC-05.3)
      if (!content || content.trim().length === 0) {
        return res.status(400).json({ error: "content is required and cannot be empty" });
      }

      // Validate expiry window
      const ALLOWED_HOURS = [1, 6, 24, 48];
      if (!ALLOWED_HOURS.includes(Number(expiresInHours))) {
        return res.status(400).json({ error: "expiresInHours must be one of: 1, 6, 24, 48" });
      }

      // User must belong to a community before posting
      if (!user.community_id) {
        return res.status(403).json({ error: "You must join a community before posting" });
      }

      const postId    = `post-${postCounter++}`;
      const expiresAt = new Date(
        Date.now() + Number(expiresInHours) * 60 * 60 * 1000
      ).toISOString();

      // image_url is set when a file was uploaded, null for text-only posts
      const imageUrl = req.file ? `/uploads/${req.file.originalname}` : null;

      posts[postId] = {
        id:           postId,
        user_id:      userId,
        community_id: user.community_id,
        content:      content.trim(),
        image_url:    imageUrl,
        expires_at:   expiresAt,
        created_at:   new Date().toISOString(),
      };

      return res.status(201).json(posts[postId]);
    });
  });

  // ── GET /posts ────────────────────────────────────────────────────────────
  app.get("/posts", (req, res) => {
    const userId = req.user.id;
    const user   = users[userId];

    if (!user.community_id) {
      return res.status(403).json({ error: "You must join a community before viewing posts" });
    }

    const now         = Date.now();
    const activePosts = Object.values(posts).filter(
      (p) => p.community_id === user.community_id && new Date(p.expires_at).getTime() > now
    );

    return res.json(activePosts);
  });

  return { app, posts, users };
}

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const BASE_USERS = {
  user1: { id: "user1", name: "Alice", community_id: "c1" },
  user2: { id: "user2", name: "Bob",   community_id: "c2" }, // different community
  nocom: { id: "nocom", name: "Carl",  community_id: null  }, // not in any community
};

// A minimal buffer representing a fake image file for upload tests.
// Multer validates MIME type from the multipart Content-Type header,
// not the file bytes, so any buffer works here.
const FAKE_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const FAKE_PDF  = Buffer.from("%PDF-1.4 fake pdf content");

// ---------------------------------------------------------------------------
// TC-05.1 — Create a text-only post → appears in community feed
// ---------------------------------------------------------------------------
describe("TC-05.1 – Create a text-only post and verify it appears in the feed", () => {
  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS));
  });

  it("returns 201 when a valid text-only post is created", async () => {
    const res = await request(app)
      .post("/posts")
      .set("x-user-id", "user1")
      .field("content", "Hello, Austin Neighbors!")
      .field("expiresInHours", "1");

    expect(res.status).toBe(201);
    expect(res.body.id).toBeDefined();
    expect(res.body.content).toBe("Hello, Austin Neighbors!");
    expect(res.body.image_url).toBeNull();
  });

  it("the created text-only post appears in GET /posts for the same community", async () => {
    await request(app)
      .post("/posts")
      .set("x-user-id", "user1")
      .field("content", "Community event this Saturday!")
      .field("expiresInHours", "24");

    const feedRes = await request(app)
      .get("/posts")
      .set("x-user-id", "user1");

    expect(feedRes.status).toBe(200);
    expect(Array.isArray(feedRes.body)).toBe(true);

    const found = feedRes.body.some((p) => p.content === "Community event this Saturday!");
    expect(found).toBe(true);
  });

  it("a post from one community does NOT appear in a different community's feed", async () => {
    await request(app)
      .post("/posts")
      .set("x-user-id", "user1")     // user1 is in community c1
      .field("content", "Only for c1 members")
      .field("expiresInHours", "6");

    const feedRes = await request(app)
      .get("/posts")
      .set("x-user-id", "user2");    // user2 is in community c2

    expect(feedRes.status).toBe(200);
    const leaked = feedRes.body.some((p) => p.content === "Only for c1 members");
    expect(leaked).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// TC-05.2 — Create a post with an image → post renders image in feed
// ---------------------------------------------------------------------------
describe("TC-05.2 – Create a post with an image and verify it renders in the feed", () => {
  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS));
  });

  it("returns 201 and an image_url when a post is created with a jpg image", async () => {
    const res = await request(app)
      .post("/posts")
      .set("x-user-id", "user1")
      .field("content", "Check out this photo!")
      .field("expiresInHours", "6")
      .attach("image", FAKE_JPEG, { filename: "photo.jpg", contentType: "image/jpeg" });

    expect(res.status).toBe(201);
    expect(res.body.image_url).not.toBeNull();
    expect(res.body.image_url).toMatch(/\/uploads\//);
  });

  it("returns 201 and an image_url when a post is created with a png image", async () => {
    const res = await request(app)
      .post("/posts")
      .set("x-user-id", "user1")
      .field("content", "PNG image post")
      .field("expiresInHours", "6")
      .attach("image", FAKE_JPEG, { filename: "photo.png", contentType: "image/png" });

    expect(res.status).toBe(201);
    expect(res.body.image_url).not.toBeNull();
  });

  it("the post with an image appears in the feed with its image_url", async () => {
    await request(app)
      .post("/posts")
      .set("x-user-id", "user1")
      .field("content", "Image in the feed!")
      .field("expiresInHours", "48")
      .attach("image", FAKE_JPEG, { filename: "event.jpg", contentType: "image/jpeg" });

    const feedRes = await request(app)
      .get("/posts")
      .set("x-user-id", "user1");

    expect(feedRes.status).toBe(200);
    const post = feedRes.body.find((p) => p.content === "Image in the feed!");
    expect(post).toBeDefined();
    expect(post.image_url).not.toBeNull();
    expect(post.image_url).toMatch(/\/uploads\//);
  });

  it("rejects a non-image file (pdf) with a 400 error", async () => {
    const res = await request(app)
      .post("/posts")
      .set("x-user-id", "user1")
      .field("content", "Trying to upload a pdf")
      .field("expiresInHours", "1")
      .attach("image", FAKE_PDF, { filename: "doc.pdf", contentType: "application/pdf" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/jpg and png/i);
  });
});

// ---------------------------------------------------------------------------
// TC-05.3 — Submit empty text field → validation error shown
// ---------------------------------------------------------------------------
describe("TC-05.3 – Validation errors on bad input", () => {
  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS));
  });

  it("returns 400 when content is an empty string", async () => {
    const res = await request(app)
      .post("/posts")
      .set("x-user-id", "user1")
      .field("content", "")
      .field("expiresInHours", "1");

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/content is required/i);
  });

  it("returns 400 when content is only whitespace", async () => {
    const res = await request(app)
      .post("/posts")
      .set("x-user-id", "user1")
      .field("content", "   ")
      .field("expiresInHours", "1");

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/content is required/i);
  });

  it("returns 400 when content field is missing entirely", async () => {
    const res = await request(app)
      .post("/posts")
      .set("x-user-id", "user1")
      .field("expiresInHours", "1");

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/content is required/i);
  });

  it("returns 400 when expiresInHours is not a valid option", async () => {
    const res = await request(app)
      .post("/posts")
      .set("x-user-id", "user1")
      .field("content", "Valid content")
      .field("expiresInHours", "99");

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/expiresInHours/i);
  });

  it("returns 403 when a user who has not joined a community tries to post", async () => {
    const res = await request(app)
      .post("/posts")
      .set("x-user-id", "nocom")
      .field("content", "I have no community")
      .field("expiresInHours", "1");

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/join a community/i);
  });
});

// ---------------------------------------------------------------------------
// TC-05.4 — Verify the post record stores the correct user_id and community_id
// Simulates a DB verification: checks in-memory state after creation,
// mirroring what a real DB query would confirm.
// ---------------------------------------------------------------------------
describe("TC-05.4 – Post record stores correct user_id and community_id", () => {
  let app, posts;

  beforeEach(() => {
    ({ app, posts } = buildApp(BASE_USERS));
  });

  it("saved post has the correct user_id matching the authenticated user", async () => {
    const res = await request(app)
      .post("/posts")
      .set("x-user-id", "user1")
      .field("content", "Verify my user ID")
      .field("expiresInHours", "1");

    expect(res.status).toBe(201);
    const saved = posts[res.body.id];
    expect(saved.user_id).toBe("user1");
  });

  it("saved post has the correct community_id matching the user's community", async () => {
    const res = await request(app)
      .post("/posts")
      .set("x-user-id", "user1")
      .field("content", "Verify my community ID")
      .field("expiresInHours", "1");

    expect(res.status).toBe(201);
    const saved = posts[res.body.id];
    expect(saved.community_id).toBe(BASE_USERS.user1.community_id);
  });

  it("two users in different communities create posts with their own community_id", async () => {
    const res1 = await request(app)
      .post("/posts")
      .set("x-user-id", "user1")
      .field("content", "Post from user1")
      .field("expiresInHours", "1");

    const res2 = await request(app)
      .post("/posts")
      .set("x-user-id", "user2")
      .field("content", "Post from user2")
      .field("expiresInHours", "1");

    expect(posts[res1.body.id].community_id).toBe("c1");
    expect(posts[res2.body.id].community_id).toBe("c2");
  });
});

// ---------------------------------------------------------------------------
// Additional — Expiration filtering
// GET /posts must exclude posts whose expires_at has passed.
//
// Fake timers conflict with supertest's internal async machinery, so
// expiration is tested by pre-seeding the fixture with posts that have
// already-past or future expires_at timestamps.
// ---------------------------------------------------------------------------
describe("Additional – Expired posts are excluded from the feed", () => {
  const ONE_HOUR_AGO     = new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString();
  const FORTY_EIGHT_AHEAD = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

  const SEEDED_POSTS = {
    "post-expired": {
      id:           "post-expired",
      user_id:      "user1",
      community_id: "c1",
      content:      "This post has already expired",
      image_url:    null,
      expires_at:   ONE_HOUR_AGO,
      created_at:   new Date().toISOString(),
    },
    "post-active": {
      id:           "post-active",
      user_id:      "user1",
      community_id: "c1",
      content:      "This post is still active",
      image_url:    null,
      expires_at:   FORTY_EIGHT_AHEAD,
      created_at:   new Date().toISOString(),
    },
  };

  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS, SEEDED_POSTS));
  });

  it("an expired post does NOT appear in GET /posts", async () => {
    const feedRes = await request(app)
      .get("/posts")
      .set("x-user-id", "user1");

    expect(feedRes.status).toBe(200);
    const found = feedRes.body.some((p) => p.id === "post-expired");
    expect(found).toBe(false);
  });

  it("an active post DOES appear in GET /posts", async () => {
    const feedRes = await request(app)
      .get("/posts")
      .set("x-user-id", "user1");

    expect(feedRes.status).toBe(200);
    const found = feedRes.body.some((p) => p.id === "post-active");
    expect(found).toBe(true);
  });

  it("feed returns only active posts when both expired and active posts exist", async () => {
    const feedRes = await request(app)
      .get("/posts")
      .set("x-user-id", "user1");

    expect(feedRes.status).toBe(200);
    expect(feedRes.body.length).toBe(1);
    expect(feedRes.body[0].id).toBe("post-active");
  });
});
