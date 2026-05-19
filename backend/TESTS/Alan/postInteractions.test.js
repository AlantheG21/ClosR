import request from 'supertest';
import express from 'express';

// ---------------------------------------------------------------------------
// Inline mock app — mirrors the like and reply route logic without hitting
// a real DB, Redis, or WebSocket. In-memory stores for posts, likes, replies.
//
// buildApp returns { app, posts, likes, replies } so tests can inspect state.
// ---------------------------------------------------------------------------

function buildApp(usersOverride = {}, postsOverride = {}) {
  const app     = express();
  const users   = JSON.parse(JSON.stringify(usersOverride));
  const posts   = JSON.parse(JSON.stringify(postsOverride));
  const likes   = {};   // id → { id, user_id, post_id }
  const replies = {};   // id → { id, user_id, post_id, content, created_at, author_name }
  let likeCounter  = 1;
  let replyCounter = 1;

  app.use(express.json());

  const fakeAuth = (req, res, next) => {
    const userId = req.headers['x-user-id'];
    if (!userId || !users[userId]) return res.status(401).json({ error: 'Unauthorized' });
    req.user = { userId };
    next();
  };

  app.use(fakeAuth);

  // GET /posts — returns posts enriched with like_count, reply_count, liked_by_me
  app.get('/posts', (req, res) => {
    const user = users[req.user.userId];
    const now  = Date.now();

    const result = Object.values(posts)
      .filter(p =>
        p.apartment_id === user.apartment_id &&
        (p.expires_at === null || new Date(p.expires_at).getTime() > now)
      )
      .map(p => {
        const postLikes   = Object.values(likes).filter(l => l.post_id === p.id);
        const postReplies = Object.values(replies).filter(r => r.post_id === p.id);
        return {
          ...p,
          like_count:  postLikes.length,
          reply_count: postReplies.length,
          liked_by_me: postLikes.some(l => l.user_id === req.user.userId),
        };
      });

    return res.json(result);
  });

  // POST /posts/:postId/like — toggles like
  app.post('/posts/:postId/like', (req, res) => {
    const { postId }  = req.params;
    const { userId }  = req.user;
    const user        = users[userId];
    const post        = posts[postId];

    if (!post) return res.status(404).json({ error: 'Post not found' });

    if (post.apartment_id !== user.apartment_id) {
      return res.status(403).json({ error: 'Post does not belong to your community' });
    }

    if (post.expires_at && new Date(post.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ error: 'Cannot like an expired post' });
    }

    const existingKey = Object.keys(likes).find(
      k => likes[k].user_id === userId && likes[k].post_id === postId
    );

    let liked;
    if (existingKey) {
      delete likes[existingKey];
      liked = false;
    } else {
      const id = `like-${likeCounter++}`;
      likes[id] = { id, user_id: userId, post_id: postId };
      liked = true;
    }

    const likeCount = Object.values(likes).filter(l => l.post_id === postId).length;
    return res.json({ liked, likeCount });
  });

  // POST /posts/:postId/replies — creates a reply
  app.post('/posts/:postId/replies', (req, res) => {
    const { postId }  = req.params;
    const { userId }  = req.user;
    const { content } = req.body;
    const user        = users[userId];
    const post        = posts[postId];

    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Reply cannot be empty' });
    }

    if (!post) return res.status(404).json({ error: 'Post not found' });

    if (post.apartment_id !== user.apartment_id) {
      return res.status(403).json({ error: 'Post does not belong to your community' });
    }

    if (post.expires_at && new Date(post.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ error: 'Cannot reply to an expired post' });
    }

    const id    = `reply-${replyCounter++}`;
    const reply = {
      id,
      user_id:     userId,
      post_id:     postId,
      content:     content.trim(),
      created_at:  new Date().toISOString(),
      author_name: user.display_name,
    };
    replies[id] = reply;

    return res.status(201).json(reply);
  });

  // GET /posts/:postId/replies — returns all replies for a post
  app.get('/posts/:postId/replies', (req, res) => {
    const { postId } = req.params;
    const post       = posts[postId];

    if (!post) return res.status(404).json({ error: 'Post not found' });

    const result = Object.values(replies)
      .filter(r => r.post_id === postId)
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    return res.json(result);
  });

  return { app, posts, likes, replies };
}

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

const ONE_HOUR_AGO = new Date(Date.now() - 60 * 60 * 1000).toISOString();
const TWO_DAYS_AHEAD = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

const BASE_USERS = {
  user1: { id: 'user1', display_name: 'Alice',   apartment_id: 'apt1' },
  user2: { id: 'user2', display_name: 'Bob',     apartment_id: 'apt1' },
  user3: { id: 'user3', display_name: 'Charlie', apartment_id: 'apt2' },
};

const BASE_POSTS = {
  'post-1': {
    id: 'post-1', user_id: 'user1', apartment_id: 'apt1',
    content: 'Hello building!', expires_at: TWO_DAYS_AHEAD,
    created_at: new Date().toISOString(),
  },
  'post-expired': {
    id: 'post-expired', user_id: 'user1', apartment_id: 'apt1',
    content: 'Old post', expires_at: ONE_HOUR_AGO,
    created_at: new Date().toISOString(),
  },
};

// ---------------------------------------------------------------------------
// TC-12.1 — Like a post → likeCount increments, liked: true
// ---------------------------------------------------------------------------
describe('TC-12.1 – Liking a post increments the count and returns liked: true', () => {
  let app, likes;

  beforeEach(() => {
    ({ app, likes } = buildApp(BASE_USERS, BASE_POSTS));
  });

  it('returns liked: true and likeCount of 1 after first like', async () => {
    const res = await request(app)
      .post('/posts/post-1/like')
      .set('x-user-id', 'user1');

    expect(res.status).toBe(200);
    expect(res.body.liked).toBe(true);
    expect(res.body.likeCount).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// TC-12.2 — Like the same post again → like removed, liked: false, count decrements
// ---------------------------------------------------------------------------
describe('TC-12.2 – Tapping like again removes the like (toggle)', () => {
  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS, BASE_POSTS));
  });

  it('second like on same post returns liked: false and likeCount of 0', async () => {
    await request(app).post('/posts/post-1/like').set('x-user-id', 'user1');

    const res = await request(app)
      .post('/posts/post-1/like')
      .set('x-user-id', 'user1');

    expect(res.status).toBe(200);
    expect(res.body.liked).toBe(false);
    expect(res.body.likeCount).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// TC-12.3 — Real-time like update visible to other users (requires live WebSocket)
// ---------------------------------------------------------------------------
describe.skip('TC-12.3 – User A likes post → User B sees updated count in real time (manual)', () => {
  it('like_updated WebSocket event delivers updated likeCount to other clients', () => {});
});

// ---------------------------------------------------------------------------
// TC-12.4 — Submit a text reply → reply in thread with author name and timestamp
// ---------------------------------------------------------------------------
describe('TC-12.4 – Submitting a reply saves it with author name and timestamp', () => {
  let app, replies;

  beforeEach(() => {
    ({ app, replies } = buildApp(BASE_USERS, BASE_POSTS));
  });

  it('returns 201 with the reply content, author_name, and created_at', async () => {
    const res = await request(app)
      .post('/posts/post-1/replies')
      .set('x-user-id', 'user1')
      .send({ content: 'Great post!' });

    expect(res.status).toBe(201);
    expect(res.body.content).toBe('Great post!');
    expect(res.body.author_name).toBe('Alice');
    expect(res.body.created_at).toBeDefined();
    expect(res.body.post_id).toBe('post-1');
  });

  it('reply appears in GET /posts/:postId/replies after submission', async () => {
    await request(app)
      .post('/posts/post-1/replies')
      .set('x-user-id', 'user1')
      .send({ content: 'See you at the lobby!' });

    const res = await request(app)
      .get('/posts/post-1/replies')
      .set('x-user-id', 'user1');

    expect(res.status).toBe(200);
    expect(res.body.length).toBe(1);
    expect(res.body[0].content).toBe('See you at the lobby!');
  });
});

// ---------------------------------------------------------------------------
// TC-12.5 — Submit reply with empty text → 400, no DB record created
// ---------------------------------------------------------------------------
describe('TC-12.5 – Empty reply is rejected with 400 and not saved', () => {
  let app, replies;

  beforeEach(() => {
    ({ app, replies } = buildApp(BASE_USERS, BASE_POSTS));
  });

  it('returns 400 when content is an empty string', async () => {
    const res = await request(app)
      .post('/posts/post-1/replies')
      .set('x-user-id', 'user1')
      .send({ content: '' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/empty/i);
  });

  it('returns 400 when content is whitespace only', async () => {
    const res = await request(app)
      .post('/posts/post-1/replies')
      .set('x-user-id', 'user1')
      .send({ content: '   ' });

    expect(res.status).toBe(400);
  });

  it('no reply record is created after a failed submission', async () => {
    await request(app)
      .post('/posts/post-1/replies')
      .set('x-user-id', 'user1')
      .send({ content: '' });

    expect(Object.keys(replies).length).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// TC-12.6 — Real-time reply visible to other users (requires live WebSocket)
// ---------------------------------------------------------------------------
describe.skip('TC-12.6 – User A replies → User B sees it in open thread in real time (manual)', () => {
  it('reply_added WebSocket event delivers the new reply to other clients', () => {});
});

// ---------------------------------------------------------------------------
// TC-12.7 — DB contains correct like row after liking
// ---------------------------------------------------------------------------
describe('TC-12.7 – Likes table contains correct row after liking', () => {
  let app, likes;

  beforeEach(() => {
    ({ app, likes } = buildApp(BASE_USERS, BASE_POSTS));
  });

  it('likes store has a row with correct user_id and post_id', async () => {
    await request(app)
      .post('/posts/post-1/like')
      .set('x-user-id', 'user1');

    const likeRows = Object.values(likes);
    expect(likeRows.length).toBe(1);
    expect(likeRows[0].user_id).toBe('user1');
    expect(likeRows[0].post_id).toBe('post-1');
  });
});

// ---------------------------------------------------------------------------
// TC-12.8 — DB contains correct reply row after replying
// ---------------------------------------------------------------------------
describe('TC-12.8 – Replies table contains correct row after replying', () => {
  let app, replies;

  beforeEach(() => {
    ({ app, replies } = buildApp(BASE_USERS, BASE_POSTS));
  });

  it('replies store has a row with correct user_id, post_id, and content', async () => {
    await request(app)
      .post('/posts/post-1/replies')
      .set('x-user-id', 'user1')
      .send({ content: 'Package arrived!' });

    const replyRows = Object.values(replies);
    expect(replyRows.length).toBe(1);
    expect(replyRows[0].user_id).toBe('user1');
    expect(replyRows[0].post_id).toBe('post-1');
    expect(replyRows[0].content).toBe('Package arrived!');
  });
});

// ---------------------------------------------------------------------------
// TC-12.9 — Attempt to like an expired post → 400
// ---------------------------------------------------------------------------
describe('TC-12.9 – Liking an expired post is blocked with 400', () => {
  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS, BASE_POSTS));
  });

  it('returns 400 when liking a post whose expires_at is in the past', async () => {
    const res = await request(app)
      .post('/posts/post-expired/like')
      .set('x-user-id', 'user1');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/expired/i);
  });
});

// ---------------------------------------------------------------------------
// TC-12.10 — Post with 0 likes and 0 replies shows numeric 0, not null
// ---------------------------------------------------------------------------
describe('TC-12.10 – New post shows 0 for like_count and reply_count', () => {
  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS, BASE_POSTS));
  });

  it('GET /posts returns like_count: 0 and reply_count: 0 for a fresh post', async () => {
    const res = await request(app)
      .get('/posts')
      .set('x-user-id', 'user1');

    expect(res.status).toBe(200);
    const post = res.body.find(p => p.id === 'post-1');
    expect(post).toBeDefined();
    expect(post.like_count).toBe(0);
    expect(post.reply_count).toBe(0);
    expect(post.liked_by_me).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// TC-12.11 — No JWT → 401 on like and reply endpoints
// ---------------------------------------------------------------------------
describe('TC-12.11 – Missing JWT returns 401 on interaction endpoints', () => {
  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS, BASE_POSTS));
  });

  it('POST /posts/:postId/like without token returns 401', async () => {
    const res = await request(app).post('/posts/post-1/like');
    expect(res.status).toBe(401);
  });

  it('POST /posts/:postId/replies without token returns 401', async () => {
    const res = await request(app)
      .post('/posts/post-1/replies')
      .send({ content: 'Hi' });
    expect(res.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// TC-12.12 — Like/reply on a post from a different community → 403
// ---------------------------------------------------------------------------
describe('TC-12.12 – Interacting with a post from a different community returns 403', () => {
  let app;

  beforeEach(() => {
    ({ app } = buildApp(BASE_USERS, BASE_POSTS));
  });

  it('POST /posts/:postId/like returns 403 when post belongs to different apartment', async () => {
    // user3 is in apt2, post-1 belongs to apt1
    const res = await request(app)
      .post('/posts/post-1/like')
      .set('x-user-id', 'user3');

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/community/i);
  });

  it('POST /posts/:postId/replies returns 403 when post belongs to different apartment', async () => {
    const res = await request(app)
      .post('/posts/post-1/replies')
      .set('x-user-id', 'user3')
      .send({ content: 'Should not work' });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/community/i);
  });
});
