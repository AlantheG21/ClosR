import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io, Socket } from 'socket.io-client';
import { router } from 'expo-router';
import { getPosts, Post } from '@/frontend_fetch/posts';
import PostCard from '@/components/PostCard';
import { BASE_URL } from '@/constants/api';

export default function FeedScreen() {
  const [posts,      setPosts]      = useState<Post[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error,      setError]      = useState('');
  const socketRef = useRef<Socket | null>(null);

  const fetchPosts = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setRefreshing(true);

      const token = await AsyncStorage.getItem('token');
      if (!token) {
        router.replace('/sign-in');
        return;
      }

      const data = await getPosts(token);
      setPosts(data);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load posts.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Connect socket and listen for real-time events
  useEffect(() => {
    let mounted = true;

    async function connectSocket() {
      const token = await AsyncStorage.getItem('token');
      if (!token || !mounted) return;

      const socket = io(BASE_URL, { auth: { token } });
      socketRef.current = socket;

      socket.on('new_post', (post: Post) => {
        if (mounted) setPosts(prev => [post, ...prev]);
      });

      socket.on('post_expired', ({ postId }: { postId: string }) => {
        if (mounted) setPosts(prev => prev.filter(p => p.id !== postId));
      });
    }

    connectSocket();

    return () => {
      mounted = false;
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, []);

  // Initial fetch
  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  // ── Loading ──────────────────────────────────────────────────────
  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#1A1A1A" />
      </View>
    );
  }

  // ── Error ────────────────────────────────────────────────────────
  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => fetchPosts()}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ── Empty state ──────────────────────────────────────────────────
  if (posts.length === 0) {
    return (
      <View style={styles.centered}>
        <Text style={styles.emptyTitle}>No posts yet.</Text>
        <Text style={styles.emptySubtitle}>Be the first to share something!</Text>
      </View>
    );
  }

  // ── Feed ─────────────────────────────────────────────────────────
  return (
    <FlatList
      data={posts}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <PostCard post={item} />}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => fetchPosts(true)}
          tintColor="#1A1A1A"
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 24,
  },

  list: {
    padding: 16,
    paddingBottom: 32,
  },

  errorText:       { fontSize: 15, color: '#C62828', textAlign: 'center' },
  retryButton:     { paddingHorizontal: 24, paddingVertical: 10, backgroundColor: '#1A1A1A', borderRadius: 12 },
  retryButtonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },

  emptyTitle:    { fontSize: 17, fontWeight: '700', color: '#1A1A1A' },
  emptySubtitle: { fontSize: 14, color: '#999999', textAlign: 'center' },
});
