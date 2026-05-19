import request from 'supertest';
import express from 'express';

const MSG_1 = 'msg-1';

function buildApp(initialReactions = {}) {
  const reactions = { ...initialReactions };

  const app = express();
  app.use(express.json());

  app.post('/messages/:messageId/reactions', (req, res) => {
    const userId    = req.headers['x-user-id'];
    const { messageId } = req.params;
    const { emoji } = req.body;

    const key      = `${userId}|${messageId}`;
    const existing = reactions[key];

    if (existing) {
      if (existing === emoji) delete reactions[key];
      else reactions[key] = emoji;
    } else {
      reactions[key] = emoji;
    }

    // Aggregate: { emoji: [userId, ...] }
    const result = {};
    for (const [k, e] of Object.entries(reactions)) {
      const [uid, mid] = k.split('|');
      if (mid !== messageId) continue;
      if (!result[e]) result[e] = [];
      result[e].push(uid);
    }

    return res.json({ reactions: result });
  });

  return { app, reactions };
}

describe('Message reactions', () => {
  it('TC-MR.1 — reacting adds the emoji to the message', async () => {
    const { app } = buildApp();

    const res = await request(app)
      .post(`/messages/${MSG_1}/reactions`)
      .set('x-user-id', 'user-a')
      .send({ emoji: '❤️' });

    expect(res.status).toBe(200);
    expect(res.body.reactions['❤️']).toContain('user-a');
  });

  it('TC-MR.2 — tapping the same emoji again removes it (toggle off)', async () => {
    const { app } = buildApp({ [`user-a|${MSG_1}`]: '❤️' });

    const res = await request(app)
      .post(`/messages/${MSG_1}/reactions`)
      .set('x-user-id', 'user-a')
      .send({ emoji: '❤️' });

    expect(res.status).toBe(200);
    expect(res.body.reactions['❤️']).toBeUndefined();
  });

  it('TC-MR.3 — tapping a different emoji replaces the old one', async () => {
    const { app } = buildApp({ [`user-a|${MSG_1}`]: '❤️' });

    const res = await request(app)
      .post(`/messages/${MSG_1}/reactions`)
      .set('x-user-id', 'user-a')
      .send({ emoji: '😂' });

    expect(res.status).toBe(200);
    expect(res.body.reactions['😂']).toContain('user-a');
    expect(res.body.reactions['❤️']).toBeUndefined();
  });

  it('TC-MR.4 — two users reacting with the same emoji stacks the count', async () => {
    const { app } = buildApp();

    await request(app)
      .post(`/messages/${MSG_1}/reactions`)
      .set('x-user-id', 'user-a')
      .send({ emoji: '😂' });

    const res = await request(app)
      .post(`/messages/${MSG_1}/reactions`)
      .set('x-user-id', 'user-b')
      .send({ emoji: '😂' });

    expect(res.body.reactions['😂']).toHaveLength(2);
    expect(res.body.reactions['😂']).toContain('user-a');
    expect(res.body.reactions['😂']).toContain('user-b');
  });
});
