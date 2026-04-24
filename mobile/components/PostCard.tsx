import React from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity } from 'react-native';
import { Post } from '@/frontend_fetch/posts';
import { getTimeRemaining, getTimeAgo } from '@/utils/timeUtils';
import { useRouter } from 'expo-router';

// =============================================================================
// PostCard
// Purely presentational — receives a Post and renders it. No fetching or state.
//
// SOLID notes:
//   SRP — this component only renders a single post card
//   OCP — future interactions (like, comment, share) can be added by extending
//         the optional props below without modifying existing rendering logic
// =============================================================================

type PostCardProps = {
  post: Post;
  // Future interaction hooks — uncomment when implementing
  // onLike?:    (postId: string) => void;
  // onComment?: (postId: string) => void;
  // onShare?:   (postId: string) => void;
};

function getInitials(name: string): string {
  return name
    .split(' ')
    .map(w => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export default function PostCard({ post }: PostCardProps) {
  const router = useRouter(); // Initialize router for navigation

  const authorName    = post.is_notice ? 'Important Notice' : (post.author_name ?? 'Resident');
  const initials      = getInitials(authorName);
  const timeAgo       = getTimeAgo(post.created_at);
  const timeRemaining = getTimeRemaining(post.expires_at);
  const imageUri      = post.image_url ?? null;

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

      {/* ── Footer: expiry label ── */}
      <View style={styles.footer}>
        <Text style={styles.expiryLabel}>{timeRemaining}</Text>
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

  footer: {
    borderTopWidth: 1,
    borderTopColor: '#F2F2F7',
    paddingTop: 10,
  },
  expiryLabel: {
    fontSize: 12,
    color: '#999999',
    fontWeight: '500',
  },
});