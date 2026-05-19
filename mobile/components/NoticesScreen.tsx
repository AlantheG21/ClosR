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
import { getNotices, Post } from '@/frontend_fetch/posts';
import PostCard from '@/components/PostCard';
import { BASE_URL } from '@/constants/api';

export default function NoticesScreen() {
  const [notices,    setNotices]    = useState<Post[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error,      setError]      = useState('');
  const socketRef = useRef<Socket | null>(null);

  const fetchNotices = useCallback(async (showRefreshing = false) => {
    try {
      if (showRefreshing) setRefreshing(true);

      const token = await AsyncStorage.getItem('token');
      if (!token) { router.replace('/sign-in'); return; }

      const data = await getNotices(token);
      setNotices(data);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load notices.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    async function connectSocket() {
      const token = await AsyncStorage.getItem('token');
      if (!token || !mounted) return;

      const socket = io(BASE_URL, { auth: { token } });
      socketRef.current = socket;

      socket.on('new_notice', (notice: Post) => {
        if (mounted) setNotices(prev => [notice, ...prev]);
      });

      socket.on('post_expired', ({ postId }: { postId: string }) => {
        if (mounted) setNotices(prev => prev.filter(n => n.id !== postId));
      });
    }

    connectSocket();

    return () => {
      mounted = false;
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, []);

  useEffect(() => { fetchNotices(); }, [fetchNotices]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#1A1A1A" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => fetchNotices()}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (notices.length === 0) {
    return (
      <View style={styles.centered}>
        <Text style={styles.emptyTitle}>No notices yet.</Text>
        <Text style={styles.emptySubtitle}>Your admin will post notices here.</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={notices}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <PostCard post={item} />}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => fetchNotices(true)}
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
  list: { padding: 16, paddingBottom: 32 },

  errorText:       { fontSize: 15, color: '#C62828', textAlign: 'center' },
  retryButton:     { paddingHorizontal: 24, paddingVertical: 10, backgroundColor: '#1A1A1A', borderRadius: 12 },
  retryButtonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },

  emptyTitle:    { fontSize: 17, fontWeight: '700', color: '#1A1A1A' },
  emptySubtitle: { fontSize: 14, color: '#999999', textAlign: 'center' },
});
