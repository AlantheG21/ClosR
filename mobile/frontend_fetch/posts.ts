const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:3000';

export type Reaction = {
  emoji:         string;
  count:         number;
  reacted_by_me: boolean;
};

export const ALLOWED_REACTIONS = ['❤️', '👍', '👎', '😂', '😮', '😢'] as const;
export type ReactionEmoji = typeof ALLOWED_REACTIONS[number];

export type Post = {
  id:           string;
  user_id:      string;
  apartment_id: string;
  content:      string;
  image_url:    string | null;
  is_notice:    boolean;
  expires_at:   string;
  created_at:   string;
  author_name:  string | null;
  like_count:   number;
  reply_count:  number;
  liked_by_me:  boolean;
};

export type Reply = {
  id:          string;
  user_id:     string;
  post_id:     string;
  content:     string;
  created_at:  string;
  author_name: string;
};

// ─── Create Post ──────────────────────────────────────────────────────────────

export async function createPost(
  token:            string,
  content:          string,
  expirationOption: string,
  imageUri?:        string,
  imageType?:       string,
  isNotice?:        boolean,
): Promise<Post> {
  const body = new FormData();
  body.append('content', content);
  body.append('expiration_option', expirationOption);
  if (isNotice) body.append('is_notice', 'true');

  if (imageUri) {
    const ext = imageUri.split('.').pop()?.toLowerCase() ?? 'jpg';
    body.append('image', {
      uri:  imageUri,
      type: imageType ?? 'image/jpeg',
      name: `photo.${ext}`,
    } as any);
  }

  const res = await fetch(`${API_URL}/posts`, {
    method:  'POST',
    headers: { Authorization: `Bearer ${token}` },
    body,
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to create post.');
  return data;
}

// ─── Get Posts ────────────────────────────────────────────────────────────────

export async function getPosts(token: string): Promise<Post[]> {
  const res = await fetch(`${API_URL}/posts`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch posts.');
  return data;
}

// ─── Get Notices ──────────────────────────────────────────────────────────────

export async function getNotices(token: string): Promise<Post[]> {
  const res = await fetch(`${API_URL}/posts/notices`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch notices.');
  return data;
}

// ─── Toggle Like ──────────────────────────────────────────────────────────────

export async function toggleLike(
  token: string,
  postId: string,
): Promise<{ liked: boolean; likeCount: number }> {
  const res = await fetch(`${API_URL}/posts/${postId}/like`, {
    method:  'POST',
    headers: { Authorization: `Bearer ${token}` },
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to toggle like.');
  return data;
}

// ─── Get Replies ──────────────────────────────────────────────────────────────

export async function getReplies(token: string, postId: string): Promise<Reply[]> {
  const res = await fetch(`${API_URL}/posts/${postId}/replies`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to fetch replies.');
  return data;
}

// ─── Create Reply ─────────────────────────────────────────────────────────────

export async function createReply(
  token: string,
  postId: string,
  content: string,
): Promise<Reply> {
  const res = await fetch(`${API_URL}/posts/${postId}/replies`, {
    method:  'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body:    JSON.stringify({ content }),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to submit reply.');
  return data;
}
