import { createClient } from 'redis';
import { deleteExpiredPost } from './postService.js';
import { getIo } from '../config/socket.js';

// =============================================================================
// Redis Expiry Subscriber
//
// Listens for Redis keyspace notifications on the __keyevent@0__:expired
// channel. When a post:{id} key expires, the subscriber parses the post ID
// and deletes the corresponding record from the DB.
//
// Why a separate client?
// Redis does not allow a connection in subscribe mode to run regular commands.
// This client is dedicated exclusively to subscribing.
// =============================================================================

const subscriber = createClient({
  socket: {
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
  },
});

subscriber.on('error', (err) => console.error('[RedisSubscriber] Error:', err));

export async function startExpirySubscriber() {
  await subscriber.connect();

  // Enable keyspace notifications for expired events.
  // 'E' = keyevent notifications, 'x' = expired events.
  // This is safe to set on every startup — it is idempotent.
  await subscriber.sendCommand(['CONFIG', 'SET', 'notify-keyspace-events', 'Ex']);

  // Subscribe to the expired key event channel for DB 0
  await subscriber.subscribe('__keyevent@0__:expired', async (key) => {
    if (!key.startsWith('post:')) return;

    const postId = key.slice('post:'.length);
    const apartmentId = await deleteExpiredPost(postId);

    if (apartmentId) {
      try {
        getIo().to(apartmentId).emit('post_expired', { postId });
      } catch (e) {
        console.error('[RedisSubscriber] Socket emit failed:', e);
      }
    }
  });

  console.log('[RedisSubscriber] Listening for expired post keys...');
}
