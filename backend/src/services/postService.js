import sql      from '../config/db.js';
import supabase from '../config/supabaseStorage.js';

// =============================================================================
// PostService
// Handles post-level DB operations called by background services.
// Kept separate from the route handler so the expiry subscriber (and future
// services) can call DB logic without going through HTTP.
// =============================================================================

const BUCKET = 'post-images';

// Extracts the storage filename from a Supabase public URL.
// e.g. "https://...supabase.co/storage/v1/object/public/post-images/abc.jpg" → "abc.jpg"
// Returns null if the URL is not a Supabase Storage URL for this bucket.
function extractStorageFilename(imageUrl) {
  if (!imageUrl) return null;
  const marker = `/object/public/${BUCKET}/`;
  const idx = imageUrl.indexOf(marker);
  if (idx === -1) return null;
  return imageUrl.slice(idx + marker.length);
}

// Deletes the image from Supabase Storage if the post has one.
async function deleteStorageImage(imageUrl) {
  const filename = extractStorageFilename(imageUrl);
  if (!filename) return;
  const { error } = await supabase.storage.from(BUCKET).remove([filename]);
  if (error) console.error(`[PostService] Failed to delete storage image "${filename}":`, error);
}

// Deletes a single post by ID. Called by the Redis expiry subscriber when a
// post:{id} key expires, meaning the post's TTL has elapsed.
export async function deleteExpiredPost(postId) {
  try {
    const [post] = await sql`DELETE FROM posts WHERE id = ${postId} RETURNING image_url`;
    if (post) await deleteStorageImage(post.image_url);
    console.log(`[PostService] Deleted expired post: ${postId}`);
  } catch (err) {
    console.error(`[PostService] Failed to delete expired post ${postId}:`, err);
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
      RETURNING image_url
    `;
    if (result.length > 0) {
      await Promise.all(result.map(p => deleteStorageImage(p.image_url)));
      console.log(`[PostService] Startup cleanup: deleted ${result.length} expired post(s)`);
    }
  } catch (err) {
    console.error('[PostService] Startup cleanup failed:', err);
  }
}
