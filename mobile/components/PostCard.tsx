import React, { useState, useEffect } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { Post, Reply, toggleLike } from '@/frontend_fetch/posts';
import { getTimeRemaining, getTimeAgo } from '@/utils/timeUtils';
import { useRouter } from 'expo-router';
import ReplyThread from '@/components/ReplyThread';

// =============================================================================
// PostCard
// Renders a single post with like/reply interaction buttons.
// Like updates are optimistic — rolled back if the request fails.
// Reply thread is rendered lazily on first expand.
// =============================================================================

type PostCardProps = {
  post:          Post;
  token:         string;
  pendingReply?: Reply | null;
};

function getInitials(name: string): string {
  return name
    .split(' ')
    .map(w => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export default function PostCard({ post, token, pendingReply }: PostCardProps) {
  const router = useRouter(); // <-- Fix added here

  //const authorName    = post.author_name ?? 'Resident';
  const authorName    = post.is_notice ? 'Important Notice' : (post.author_name ?? 'Resident');
  const initials      = getInitials(authorName);
  const timeAgo       = getTimeAgo(post.created_at);
  const timeRemaining = getTimeRemaining(post.expires_at);
  const imageUri      = post.image_url ?? null;
  const isExpired     = !!post.expires_at && new Date(post.expires_at) < new Date();

  const [likeCount,   setLikeCount]   = useState(post.like_count);
  const [likedByMe,   setLikedByMe]   = useState(post.liked_by_me);
  const [replyCount,  setReplyCount]  = useState(post.reply_count);
  const [replyOpen,   setReplyOpen]   = useState(false);
  const [likeError,   setLikeError]   = useState('');

  // Sync like state when feed refreshes (e.g. from another user's like via socket)
  useEffect(() => {
    setLikeCount(post.like_count);
    setLikedByMe(post.liked_by_me);
  }, [post.like_count, post.liked_by_me]);

  // Increment reply count when a socket reply arrives for this post
  useEffect(() => {
    if (!pendingReply) return;
    setReplyCount(prev => prev + 1);
  }, [pendingReply]);

  const handleLike = async () => {
    if (isExpired) return;

    // Optimistic update
    const prevCount   = likeCount;
    const prevLiked   = likedByMe;
    setLikedByMe(!likedByMe);
    setLikeCount(likedByMe ? likeCount - 1 : likeCount + 1);
    setLikeError('');

    try {
      const result = await toggleLike(token, post.id);
      setLikedByMe(result.liked);
      setLikeCount(result.likeCount);
    } catch {
      // Roll back on failure
      setLikedByMe(prevLiked);
      setLikeCount(prevCount);
      setLikeError('Could not update like. Try again.');
    }
  };

  // Navigate to the profile screen when the header is pressed
  const handleProfilePress = () => {
    if (!post.is_notice && post.user_id) {
      router.push(`/profile/${post.user_id}`);
    }
  };

  return (
    <View style={styles.card}>

      {/* ── Header: avatar + author + time ago ── */}
      <TouchableOpacity
        style={styles.header}
        onPress={handleProfilePress}
        disabled={post.is_notice} // Disable clicks if it's an Important Notice
        activeOpacity={post.is_notice ? 1 : 0.6} // Give touch feedback only if clickable
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
        <View style={styles.headerText}>
          <Text style={[styles.authorName, post.is_notice && styles.noticeAuthorName]}>
            {authorName}
          </Text>
          <Text style={styles.timeAgo}>{timeAgo}</Text>
        </View>
      </TouchableOpacity>

      {/* ── Content ── */}
      <Text style={styles.content}>{post.content}</Text>

      {/* ── Image (optional) ── */}
      {imageUri && (
        <Image
          source={{ uri: imageUri }}
          style={styles.image}
          resizeMode="cover"
        />
      )}

      {/* ── Interaction bar ── */}
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={handleLike}
          disabled={isExpired}
          activeOpacity={0.7}
        >
          <Text style={[styles.actionIcon, likedByMe && styles.likedIcon, isExpired && styles.disabledText]}>
            {likedByMe ? '♥' : '♡'}
          </Text>
          <Text style={[styles.actionCount, isExpired && styles.disabledText]}>{likeCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => !isExpired && setReplyOpen(o => !o)}
          disabled={isExpired}
          activeOpacity={0.7}
        >
          <Text style={[styles.actionIcon, isExpired && styles.disabledText]}>💬</Text>
          <Text style={[styles.actionCount, isExpired && styles.disabledText]}>{replyCount}</Text>
        </TouchableOpacity>
      </View>

      {likeError ? <Text style={styles.likeError}>{likeError}</Text> : null}

      {/* ── Inline reply thread (lazy) ── */}
      {replyOpen && (
        <ReplyThread
          postId={post.id}
          token={token}
          pendingReply={pendingReply}
          isExpired={isExpired}
        />
      )}

      {/* ── Footer: expiry label ── */}
      <View style={styles.footer}>
        <Text style={[styles.expiryLabel, isExpired && styles.expiredLabel]}>{timeRemaining}</Text>
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1A1A1A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText:  { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  headerText:  { flex: 1 },
  authorName:  { fontSize: 14, fontWeight: '600', color: '#1A1A1A' },
  noticeAuthorName: { color: '#C62828' },
  timeAgo:     { fontSize: 12, color: '#999999', marginTop: 1 },

  content: {
    fontSize: 15,
    color: '#1A1A1A',
    lineHeight: 22,
    marginBottom: 12,
  },

  image: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    backgroundColor: '#F2F2F7',
    marginBottom: 12,
  },

  actions: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 4,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  actionIcon:   { fontSize: 18, color: '#1A1A1A' },
  likedIcon:    { color: '#E53935' },
  actionCount:  { fontSize: 14, color: '#1A1A1A', fontWeight: '500' },
  disabledText: { color: '#CCCCCC' },
  likeError:    { fontSize: 12, color: '#C62828', marginTop: 2 },

  footer: {
    borderTopWidth: 1,
    borderTopColor: '#F2F2F7',
    paddingTop: 10,
    marginTop: 10,
  },
  expiryLabel:  { fontSize: 12, color: '#999999', fontWeight: '500' },
  expiredLabel: { color: '#CCCCCC' },
});