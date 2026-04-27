import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Reply, getReplies, createReply } from '@/frontend_fetch/posts';
import { getTimeAgo } from '@/utils/timeUtils';
import { useRouter } from 'expo-router';

// =============================================================================
// ReplyThread
// Fetches and displays replies for a single post. Rendered lazily — only
// mounted when the user expands the thread on a PostCard.
// =============================================================================

type ReplyThreadProps = {
  postId:        string;
  token:         string;
  pendingReply?: Reply | null;
  isExpired:     boolean;
};

export default function ReplyThread({ postId, token, pendingReply, isExpired }: ReplyThreadProps) {
    const router = useRouter();
  const [replies,    setReplies]    = useState<Reply[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [replyText,  setReplyText]  = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [inputError, setInputError] = useState('');

  useEffect(() => {
    getReplies(token, postId)
      .then(setReplies)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // Append socket reply if not already in list
  useEffect(() => {
    if (!pendingReply) return;
    setReplies(prev => {
      if (prev.some(r => r.id === pendingReply.id)) return prev;
      return [...prev, pendingReply];
    });
  }, [pendingReply]);

  const handleSubmit = async () => {
    if (!replyText.trim()) {
      setInputError('Reply cannot be empty.');
      return;
    }
    setSubmitting(true);
    setInputError('');
    try {
      const newReply = await createReply(token, postId, replyText.trim());
      setReplies(prev => [...prev, newReply]);
      setReplyText('');
    } catch (err) {
      setInputError(err instanceof Error ? err.message : 'Failed to submit reply.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="small" color="#1A1A1A" />
      </View>
    );
  }

  return (
    <View style={styles.container}>

      {/* ── Reply list ── */}
      {replies.length === 0 ? (
        <Text style={styles.emptyText}>No replies yet. Be the first!</Text>
      ) : (
        replies.map(reply => (
          <View key={reply.id} style={styles.replyRow}>
            <View style={styles.replyHeader}>
              <TouchableOpacity
                activeOpacity={0.6}
                onPress={() => router.push(`/profile/${reply.user_id}`)}
              >
                <Text style={styles.replyAuthor}>{reply.author_name}</Text>
              </TouchableOpacity>

              <Text style={styles.replyTime}>{getTimeAgo(reply.created_at)}</Text>
            </View>
            <Text style={styles.replyContent}>{reply.content}</Text>
          </View>
        ))
      )}

      {/* ── Input (hidden for expired posts) ── */}
      {!isExpired && (
        <View style={styles.inputArea}>
          <View style={styles.inputRow}>
            <TextInput
              style={[styles.input, inputError ? styles.inputError : null]}
              placeholder="Write a reply..."
              placeholderTextColor="#999"
              value={replyText}
              onChangeText={t => { setReplyText(t); if (inputError) setInputError(''); }}
              multiline
            />
            <TouchableOpacity
              style={[styles.sendButton, submitting && styles.sendButtonDisabled]}
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.7}
            >
              {submitting
                ? <ActivityIndicator size="small" color="#FFFFFF" />
                : <Text style={styles.sendButtonText}>Send</Text>
              }
            </TouchableOpacity>
          </View>
          {inputError ? <Text style={styles.inputErrorText}>{inputError}</Text> : null}
        </View>
      )}

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F2F2F7',
    paddingTop: 12,
    gap: 10,
  },
  center: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#999999',
    textAlign: 'center',
    paddingVertical: 4,
  },

  replyRow: {
    gap: 2,
  },
  replyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  replyAuthor: { fontSize: 13, fontWeight: '600', color: '#1A1A1A' },
  replyTime:   { fontSize: 11, color: '#999999' },
  replyContent:{ fontSize: 14, color: '#333333', lineHeight: 20 },

  inputArea: { gap: 4 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: '#1A1A1A',
    maxHeight: 80,
  },
  inputError: {
    borderWidth: 1,
    borderColor: '#C62828',
  },
  inputErrorText: { fontSize: 12, color: '#C62828' },
  sendButton: {
    backgroundColor: '#1A1A1A',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 56,
  },
  sendButtonDisabled: { backgroundColor: '#999999' },
  sendButtonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
});
