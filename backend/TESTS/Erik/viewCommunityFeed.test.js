import request from 'supertest';
import express from 'express';

// ---------------------------------------------------------------------------
// SC-06 – View Community Feed
//
// No real DB, Redis, or Socket.io needed.
//
// buildApp returns { app } so tests can make supertest requests against it.
// ---------------------------------------------------------------------------

function buildApp(usersOverride = {}, postsOverride = {}) {
  const app   = express();
  const users = JSON.parse(JSON.stringify(usersOverride));
  const posts = JSON.parse(JSON.stringify(postsOverride));

  app.use(express.json());

  // Fake auth middleware — reads x-user-id header instead of a real JWT
  const fakeAuth = (req, res, next) => {
    const userId = req.headers['x-user-id'];
    if (!userId || !users[userId]) return res.status(401).json({ error: 'Unauthorized' });
    req.user = { id: userId };
    next();
  };

  app.use(fakeAuth);

  // GET /posts — mirrors the real route logic
  app.get('/posts', (req, res) => {
    const user = users[req.user.id];
    if (!user.apartment_id) {
      return res.status(403).json({ error: 'You must enter a lock code before viewing posts' });
    }

    const now         = Date.now();
    const activePosts = Object.values(posts)
      .filter(
        (p) =>
          p.apartment_id === user.apartment_id &&
          (p.expires_at === null || new Date(p.expires_at).getTime() > now)
      )
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return res.json(activePosts);
  });

  // DELETE /posts/:id — simulates deleteExpiredPost called by the Redis subscriber
  app.delete('/posts/:id', (req, res) => {
    if (!posts[req.params.id]) return res.status(404).json({ error: 'Post not found' });
    delete posts[req.params.id];
    return res.status(200).json({ message: 'Deleted' });
  });

  return { app };
}

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const ONE_HOUR_AGO      = new Date(Date.now() - 1  * 60 * 60 * 1000).toISOString();
const ONE_HOUR_AHEAD    = new Date(Date.now() + 1  * 60 * 60 * 1000).toISOString();
const TWO_HOURS_AHEAD   = new Date(Date.now() + 2  * 60 * 60 * 1000).toISOString();
const FORTY_EIGHT_AHEAD = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

const BASE_USERS = {
  user1: { id: 'user1', name: 'Alice', apartment_id: 'apt1' },
  user2: { id: 'user2', name: 'Bob',   apartment_id: 'apt1' },
  user3: { id: 'user3', name: 'Carol', apartment_id: 'apt2' }, // different community
};

// Pre-seeded posts: two active in apt1, one active in apt2, one expired in apt1
const BASE_POSTS = {
  'post-older': {
    id:           'post-older',
    user_id:      'user1',
    apartment_id: 'apt1',
    content:      'Older post',
    image_url:    null,
    author_name:  'Alice',
    expires_at:   FORTY_EIGHT_AHEAD,
    created_at:   new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), // 2h ago
  },
  'post-newer': {
    id:           'post-newer',
    user_id:      'user2',
    apartment_id: 'apt1',
    content:      'Newer post',
    image_url:    null,
    author_name:  'Bob',
    expires_at:   FORTY_EIGHT_AHEAD,
    created_at:   new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString(), // 1h ago
  },
  'post-other-community': {
    id:           'post-other-community',
    user_id:      'user3',
    apartment_id: 'apt2',
    content:      'Post from a different building',
    image_url:    null,
    author_name:  'Carol',
    expires_at:   FORTY_EIGHT_AHEAD,
    created_at:   new Date().toISOString(),
  },
  'post-expired': {
    id:           'post-expired',
    user_id:      'user1',
    apartment_id: 'apt1',
    content:      'This post already expired',
    image_url:    null,
    author_name:  'Alice',
    expires_at:   ONE_HOUR_AGO,
    created_at:   new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
  },
};

// ---------------------------------------------------------------------------
// TC-06.1 — Open feed when posts exist → all active posts shown, newest first
// ---------------------------------------------------------------------------
describe('TC-06.1 – Active posts returned newest first', () => {
  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS, BASE_POSTS));
  });

  it('GET /posts returns 200 with active posts', async () => {
    const res = await request(app)
      .get('/posts')
      .set('x-user-id', 'user1');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('posts are sorted newest first', async () => {
    const res = await request(app)
      .get('/posts')
      .set('x-user-id', 'user1');

    expect(res.status).toBe(200);
    const dates = res.body.map((p) => new Date(p.created_at).getTime());
    for (let i = 1; i < dates.length; i++) {
      expect(dates[i - 1]).toBeGreaterThanOrEqual(dates[i]);
    }
  });

  it('expired post is not included in the feed', async () => {
    const res = await request(app)
      .get('/posts')
      .set('x-user-id', 'user1');

    expect(res.status).toBe(200);
    expect(res.body.some((p) => p.id === 'post-expired')).toBe(false);
  });
});


// ---------------------------------------------------------------------------
// TC-06.3 — Posts from other communities are NOT shown in the feed
// ---------------------------------------------------------------------------
describe('TC-06.3 – Posts scoped to user\'s community only', () => {
  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS, BASE_POSTS));
  });

  it('apt1 user does not see posts from apt2', async () => {
    const res = await request(app)
      .get('/posts')
      .set('x-user-id', 'user1');

    expect(res.status).toBe(200);
    expect(res.body.some((p) => p.apartment_id === 'apt2')).toBe(false);
  });

  it('apt2 user does not see posts from apt1', async () => {
    const res = await request(app)
      .get('/posts')
      .set('x-user-id', 'user3');

    expect(res.status).toBe(200);
    expect(res.body.some((p) => p.apartment_id === 'apt1')).toBe(false);
  });

  it('each user only sees posts from their own apartment_id', async () => {
    const res1 = await request(app).get('/posts').set('x-user-id', 'user1');
    const res3 = await request(app).get('/posts').set('x-user-id', 'user3');

    expect(res1.body.every((p) => p.apartment_id === 'apt1')).toBe(true);
    expect(res3.body.every((p) => p.apartment_id === 'apt2')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// TC-06.4 — Post expires → disappears from feed (subscriber fires)
//
// Simulates the Redis expiry subscriber by calling DELETE /posts/:id,
// which mirrors what deleteExpiredPost does in production.
// ---------------------------------------------------------------------------
describe('TC-06.4 – Post removed from feed when expiry subscriber fires', () => {
  const POSTS_FOR_EXPIRY = {
    'post-will-expire': {
      id:           'post-will-expire',
      user_id:      'user1',
      apartment_id: 'apt1',
      content:      'About to expire',
      image_url:    null,
      expires_at:   ONE_HOUR_AHEAD,
      created_at:   new Date().toISOString(),
    },
    'post-stays': {
      id:           'post-stays',
      user_id:      'user1',
      apartment_id: 'apt1',
      content:      'This one stays',
      image_url:    null,
      expires_at:   FORTY_EIGHT_AHEAD,
      created_at:   new Date().toISOString(),
    },
  };

  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS, POSTS_FOR_EXPIRY));
  });

  it('expired post is absent from GET /posts after subscriber deletes it', async () => {
    // Simulate subscriber callback
    await request(app).delete('/posts/post-will-expire').set('x-user-id', 'user1');

    const res = await request(app).get('/posts').set('x-user-id', 'user1');
    expect(res.status).toBe(200);
    expect(res.body.some((p) => p.id === 'post-will-expire')).toBe(false);
  });

  it('other posts remain after one post expires', async () => {
    await request(app).delete('/posts/post-will-expire').set('x-user-id', 'user1');

    const res = await request(app).get('/posts').set('x-user-id', 'user1');
    expect(res.status).toBe(200);
    expect(res.body.some((p) => p.id === 'post-stays')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// TC-06.5 — Feed with no posts → GET /posts returns empty array
//
// The empty-state UI ('No posts yet. Be the first!') is rendered by FeedScreen
// when the array length is 0. Here we verify the API returns an empty array.
// ---------------------------------------------------------------------------
describe('TC-06.5 – Empty feed returns empty array', () => {
  it('GET /posts returns [] when no active posts exist for the community', async () => {
    const { app } = buildApp(BASE_USERS, {}); // no posts seeded

    const res = await request(app)
      .get('/posts')
      .set('x-user-id', 'user1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});


// ---------------------------------------------------------------------------
// TC-06.7 — GET /posts without JWT → 401 returned
// ---------------------------------------------------------------------------
describe('TC-06.7 – GET /posts without JWT returns 401', () => {
  it('returns 401 when no x-user-id / token is provided', async () => {
    const { app } = buildApp(BASE_USERS, BASE_POSTS);

    const res = await request(app).get('/posts'); // no auth header

    expect(res.status).toBe(401);
    expect(res.body.error).toBeDefined();
  });

  it('returns 401 for an unrecognised user ID', async () => {
    const { app } = buildApp(BASE_USERS, BASE_POSTS);

    const res = await request(app)
      .get('/posts')
      .set('x-user-id', 'ghost-user');

    expect(res.status).toBe(401);
  });
});
