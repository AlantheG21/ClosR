import sql from '../config/db.js';

// =============================================================================
// PostService
// Handles post-level DB operations called by background services.
// Kept separate from the route handler so the expiry subscriber (and future
// services) can call DB logic without going through HTTP.
// =============================================================================

// Deletes a single post by ID. Called by the Redis expiry subscriber when a
// post:{id} key expires, meaning the post's TTL has elapsed.
export async function deleteExpiredPost(postId) {
  try {
    const result = await sql`DELETE FROM posts WHERE id = ${postId} RETURNING apartment_id`;
    console.log(`[PostService] Deleted expired post: ${postId}`);
    return result[0]?.apartment_id;
  } catch (err) {
    console.error(`[PostService] Failed to delete expired post ${postId}:`, err);
    return undefined;
  }
}

// Deletes all posts whose expires_at has already passed. Called once on server
// startup to clean up any posts that expired while the server was offline
// (i.e. the Redis subscriber missed the TTL event).
export async function deleteAllExpiredPosts() {
  try {
    const result = await sql`
      DELETE FROM posts
      WHERE expires_at IS NOT NULL AND expires_at < NOW()
      RETURNING id
    `;
    if (result.length > 0) {
      console.log(`[PostService] Startup cleanup: deleted ${result.length} expired post(s)`);
    }
  } catch (err) {
    console.error('[PostService] Startup cleanup failed:', err);
  }
}
