import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BASE_URL } from '@/constants/api';

type Community = {
  id: number;
  name: string;
  description: string;
  created_at: string;
};

export default function CommunityListScreen() {
  // const router = useRouter();
  const [communities, setCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);
  const [joiningId, setJoiningId] = useState<number | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    fetchCommunities();
  }, []);

  const fetchCommunities = async () => {
    setError('');
    try {
      const token = await AsyncStorage.getItem('token');
      const res = await fetch(`${BASE_URL}/communities`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) {
        router.replace('/sign-in');
        return;
      }
      const data = await res.json();
      setCommunities(data);
    } catch (e) {
      setError('Could not load communities.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (community: Community) => {
    setJoiningId(community.id);
    try {
      const token = await AsyncStorage.getItem('token');
      const res = await fetch(`${BASE_URL}/communities/${community.id}/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.status === 400) {
        router.replace('/(tabs)');
        return;
      }
      if (res.status === 401 || res.status === 403) {
        router.replace('/sign-in');
        return;
      }
      if (!res.ok) {
        setError(data.error || 'Could not join community.');
        return;
      }
      await AsyncStorage.setItem(
        'community',
        JSON.stringify({ id: community.id, name: community.name }),
      );
      router.replace('/(tabs)');
    } catch (e) {
      setError('Could not join community.');
    } finally {
      setJoiningId(null);
    }
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#000" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Choose Your Community</Text>
        <Text style={styles.subtitle}>Pick one to join and start posting</Text>
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <FlatList
        data={communities}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardText}>
              <Text style={styles.cardTitle}>{item.name}</Text>
              {item.description ? (
                <Text style={styles.cardDesc}>{item.description}</Text>
              ) : null}
            </View>
            <TouchableOpacity
              style={[
                styles.joinButton,
                joiningId === item.id && styles.joinButtonDisabled,
              ]}
              onPress={() => handleJoin(item)}
              disabled={joiningId !== null}
              activeOpacity={0.8}
            >
              {joiningId === item.id ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.joinButtonText}>Join</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFFFFF' },
  header: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 16 },
  title: { fontSize: 32, fontWeight: '800', color: '#1A1A1A', letterSpacing: -1, marginBottom: 6 },
  subtitle: { fontSize: 15, color: '#666666' },
  list: { paddingHorizontal: 24, paddingBottom: 32 },
  card: {
    backgroundColor: '#F2F2F7',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardText: { flex: 1, marginRight: 12 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: '#1A1A1A', marginBottom: 4 },
  cardDesc: { fontSize: 13, color: '#666666' },
  joinButton: {
    backgroundColor: '#000000',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    minWidth: 64,
    alignItems: 'center',
  },
  joinButtonDisabled: { opacity: 0.5 },
  joinButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  errorText: { color: '#FF3B30', fontSize: 14, textAlign: 'center', marginBottom: 8 },
});
