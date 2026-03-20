import request from 'supertest';
import express from 'express';
import multer  from 'multer';
import { validate } from '../../src/validators/postValidator.js';

// ---------------------------------------------------------------------------
// Inline mock app — mirrors POST /posts and GET /posts route logic without
// hitting a real DB or Redis. The subscriber callback is simulated by calling
// a DELETE /posts/:id endpoint, which mirrors what deleteExpiredPost does.
//
// buildApp returns { app, posts } so tests can inspect in-memory state.
// ---------------------------------------------------------------------------

const EXPIRY_MAP = {
  '1h':  1  * 60 * 60,
  '6h':  6  * 60 * 60,
  '24h': 24 * 60 * 60,
  '48h': 48 * 60 * 60,
};
const DEFAULT_EXPIRY = '24h';

function buildApp(usersOverride = {}, postsOverride = {}) {
  const app   = express();
  const users = JSON.parse(JSON.stringify(usersOverride));
  const posts = JSON.parse(JSON.stringify(postsOverride));
  let postCounter = 1;

  const fakeAuth = (req, res, next) => {
    const userId = req.headers['x-user-id'];
    if (!userId || !users[userId]) return res.status(401).json({ error: 'Unauthorized' });
    req.user = { id: userId };
    next();
  };

  const upload = multer({ storage: multer.memoryStorage() });

  app.use(fakeAuth);

  // POST /posts — creates a post with an expiration timestamp
  app.post('/posts', (req, res) => {
    upload.single('image')(req, res, () => {
      const { content, expiration_option } = req.body;
      const userId = req.user.id;
      const user   = users[userId];

      if (!content || content.trim().length === 0) {
        return res.status(400).json({ error: 'content is required and cannot be empty' });
      }
      if (expiration_option !== undefined && !EXPIRY_MAP[expiration_option]) {
        return res.status(400).json({ error: 'expiration_option must be one of: 1h, 6h, 24h, 48h' });
      }
      if (!user.apartment_id) {
        return res.status(403).json({ error: 'You must enter a lock code before posting' });
      }

      const option     = expiration_option || DEFAULT_EXPIRY;
      const ttlSeconds = EXPIRY_MAP[option];
      const postId     = `post-${postCounter++}`;
      const expiresAt  = new Date(Date.now() + ttlSeconds * 1000).toISOString();

      posts[postId] = {
        id:           postId,
        user_id:      userId,
        apartment_id: user.apartment_id,
        content:      content.trim(),
        image_url:    null,
        expires_at:   expiresAt,
        created_at:   new Date().toISOString(),
      };

      return res.status(201).json(posts[postId]);
    });
  });

  // DELETE /posts/:id — simulates deleteExpiredPost called by the subscriber
  app.delete('/posts/:id', (req, res) => {
    const { id } = req.params;
    if (!posts[id]) return res.status(404).json({ error: 'Post not found' });
    delete posts[id];
    return res.status(200).json({ message: `Post ${id} deleted` });
  });

  // GET /posts — filters by apartment_id and excludes expired posts
  app.get('/posts', (req, res) => {
    const user = users[req.user.id];
    if (!user.apartment_id) {
      return res.status(403).json({ error: 'You must enter a lock code before viewing posts' });
    }

    const now         = Date.now();
    const activePosts = Object.values(posts).filter(
      (p) =>
        p.apartment_id === user.apartment_id &&
        (p.expires_at === null || new Date(p.expires_at).getTime() > now)
    );

    return res.json(activePosts);
  });

  return { app, posts };
}

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const BASE_USERS = {
  user1: { id: 'user1', name: 'Alice', apartment_id: 'apt1' },
};

const ONE_HOUR_AGO      = new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString();
const FORTY_EIGHT_AHEAD = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

// ---------------------------------------------------------------------------
// TC-05.4 — Submit post without selecting expiration → default 24h applied
// Tests the real postValidator.js validate() function directly.
// ---------------------------------------------------------------------------
describe('TC-05.4 – Default expiration applied when expiration_option is omitted', () => {
  it('validate() returns valid and 24h TTL when expiration_option is omitted', () => {
    const result = validate({ content: 'Hello building!' });

    expect(result.valid).toBe(true);
    expect(result.ttlSeconds).toBe(24 * 60 * 60);
  });

  it('expires_at stored in DB reflects the 24h default', async () => {
    const { app } = buildApp(BASE_USERS);
    const before  = Date.now();

    const res = await request(app)
      .post('/posts')
      .set('x-user-id', 'user1')
      .field('content', 'No expiry option');

    expect(res.status).toBe(201);

    const expiresAt   = new Date(res.body.expires_at).getTime();
    const expectedTtl = 24 * 60 * 60 * 1000;
    expect(expiresAt).toBeGreaterThanOrEqual(before + expectedTtl - 1000);
    expect(expiresAt).toBeLessThanOrEqual(before + expectedTtl + 1000);
  });
});

// ---------------------------------------------------------------------------
// TC-05.5 — Submit post with an invalid expiration_option → server returns 400
// ---------------------------------------------------------------------------
describe('TC-05.5 – Invalid expiration_option rejected with 400', () => {
  it('validate() returns invalid for an unrecognised option', () => {
    const result = validate({ content: 'Hello', expiration_option: '99h' });

    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/expiration_option/i);
  });

  it('POST /posts returns 400 when expiration_option is not a valid value', async () => {
    const { app } = buildApp(BASE_USERS);

    const res = await request(app)
      .post('/posts')
      .set('x-user-id', 'user1')
      .field('content', 'Valid content')
      .field('expiration_option', '99h');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/expiration_option/i);
  });

  it('each valid option is accepted without error', () => {
    for (const option of ['1h', '6h', '24h', '48h']) {
      const result = validate({ content: 'Hello', expiration_option: option });
      expect(result.valid).toBe(true);
    }
  });
});

// ---------------------------------------------------------------------------
// TC-05.2 — Verify Redis key exists with correct TTL after post creation
//
// This test requires a live Redis instance and is verified manually:
//   1. Start the backend server (Redis must be running)
//   2. Create a post via POST /posts
//   3. Copy the returned post id
//   4. Run: redis-cli TTL post:{id}
//   5. Confirm the returned value is a positive number matching the chosen TTL
//      e.g. for '1h' it should be close to 3600 seconds
// ---------------------------------------------------------------------------
describe.skip('TC-05.2 – Redis key has correct TTL after post creation (manual)', () => {
  it('redis-cli TTL post:{id} returns a positive value matching the chosen expiry', () => {});
});

// ---------------------------------------------------------------------------
// TC-05.1 — Post disappears from feed after expiry
// TC-05.3 — After expiry fires, post is absent from DB
//
// Both are simulated together: create a post, simulate the Redis subscriber
// callback by calling DELETE /posts/:id (what deleteExpiredPost does), then
// verify the post no longer appears in GET /posts.
// ---------------------------------------------------------------------------
describe('TC-05.1 & TC-05.3 – Post is removed when the expiry subscriber fires', () => {
  let app, posts;

  beforeEach(() => {
    ({ app, posts } = buildApp(BASE_USERS));
  });

  it('post is gone from GET /posts after deleteExpiredPost is called', async () => {
    // 1. Create the post
    const createRes = await request(app)
      .post('/posts')
      .set('x-user-id', 'user1')
      .field('content', 'This will expire soon')
      .field('expiration_option', '1h');

    expect(createRes.status).toBe(201);
    const postId = createRes.body.id;
    expect(posts[postId]).toBeDefined();

    // 2. Simulate subscriber callback: deleteExpiredPost(postId)
    const deleteRes = await request(app)
      .delete(`/posts/${postId}`)
      .set('x-user-id', 'user1');

    expect(deleteRes.status).toBe(200);

    // 3. Verify post is no longer in the in-memory store (TC-05.3)
    expect(posts[postId]).toBeUndefined();

    // 4. Verify post does not appear in GET /posts (TC-05.1)
    const feedRes = await request(app)
      .get('/posts')
      .set('x-user-id', 'user1');

    expect(feedRes.status).toBe(200);
    const found = feedRes.body.some((p) => p.id === postId);
    expect(found).toBe(false);
  });

  it('only the expired post is removed — other posts remain in the feed', async () => {
    // Create two posts
    const res1 = await request(app)
      .post('/posts')
      .set('x-user-id', 'user1')
      .field('content', 'Post that expires')
      .field('expiration_option', '1h');

    const res2 = await request(app)
      .post('/posts')
      .set('x-user-id', 'user1')
      .field('content', 'Post that stays')
      .field('expiration_option', '48h');

    // Simulate subscriber firing only for the first post
    await request(app)
      .delete(`/posts/${res1.body.id}`)
      .set('x-user-id', 'user1');

    const feedRes = await request(app)
      .get('/posts')
      .set('x-user-id', 'user1');

    expect(feedRes.status).toBe(200);
    expect(feedRes.body.some((p) => p.id === res1.body.id)).toBe(false);
    expect(feedRes.body.some((p) => p.id === res2.body.id)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// TC-05.6 — GET /posts after a post has expired → expired post absent
//
// Pre-seeds the store with an already-expired post and an active post.
// Verifies the expired one is filtered out without any subscriber involvement.
// ---------------------------------------------------------------------------
describe('TC-05.6 – Expired posts are excluded from GET /posts', () => {
  const SEEDED_POSTS = {
    'post-expired': {
      id:           'post-expired',
      user_id:      'user1',
      apartment_id: 'apt1',
      content:      'This post has already expired',
      image_url:    null,
      expires_at:   ONE_HOUR_AGO,
      created_at:   new Date().toISOString(),
    },
    'post-active': {
      id:           'post-active',
      user_id:      'user1',
      apartment_id: 'apt1',
      content:      'This post is still active',
      image_url:    null,
      expires_at:   FORTY_EIGHT_AHEAD,
      created_at:   new Date().toISOString(),
    },
  };

  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS, SEEDED_POSTS));
  });

  it('expired post does NOT appear in GET /posts', async () => {
    const feedRes = await request(app)
      .get('/posts')
      .set('x-user-id', 'user1');

    expect(feedRes.status).toBe(200);
    expect(feedRes.body.some((p) => p.id === 'post-expired')).toBe(false);
  });

  it('active post DOES appear in GET /posts', async () => {
    const feedRes = await request(app)
      .get('/posts')
      .set('x-user-id', 'user1');

    expect(feedRes.status).toBe(200);
    expect(feedRes.body.some((p) => p.id === 'post-active')).toBe(true);
  });

  it('feed returns only active posts when both expired and active posts exist', async () => {
    const feedRes = await request(app)
      .get('/posts')
      .set('x-user-id', 'user1');

    expect(feedRes.status).toBe(200);
    expect(feedRes.body.length).toBe(1);
    expect(feedRes.body[0].id).toBe('post-active');
  });
});
