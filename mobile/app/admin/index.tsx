import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, router, useFocusEffect } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getMembers, removeMember, Member } from '@/frontend_fetch/admin';
import NoticesScreen from '@/components/NoticesScreen';

type AdminTab = 'members' | 'post' | 'notices';

// ── Icons ──────────────────────────────────────────────────────────
const MembersIcon = ({ active }: { active: boolean }) => (
  <View style={{ width: 24, height: 24, justifyContent: 'center', alignItems: 'center', gap: 3 }}>
    <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: active ? '#1A1A1A' : '#ADADAD' }} />
    <View style={{ width: 16, height: 7, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderWidth: 2, borderBottomWidth: 0, borderColor: active ? '#1A1A1A' : '#ADADAD' }} />
  </View>
);

const PostIcon = ({ active }: { active: boolean }) => (
  <View style={{ width: 24, height: 24, justifyContent: 'center', alignItems: 'center' }}>
    <View style={{ width: 20, height: 20, borderRadius: 5, borderWidth: 2, borderColor: active ? '#1A1A1A' : '#ADADAD', justifyContent: 'center', alignItems: 'center' }}>
      <View style={{ width: 10, height: 2, backgroundColor: active ? '#1A1A1A' : '#ADADAD', borderRadius: 1 }} />
      <View style={{ width: 2, height: 10, backgroundColor: active ? '#1A1A1A' : '#ADADAD', borderRadius: 1, position: 'absolute' }} />
    </View>
  </View>
);

const NoticesIcon = ({ active }: { active: boolean }) => (
  <View style={{ width: 24, height: 24, justifyContent: 'center', alignItems: 'center' }}>
    <View style={{ width: 14, height: 16, borderRadius: 7, borderWidth: 2, borderColor: active ? '#1A1A1A' : '#ADADAD', borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }} />
    <View style={{ width: 6, height: 2, backgroundColor: active ? '#1A1A1A' : '#ADADAD', marginTop: 1 }} />
  </View>
);

// ── Members list ───────────────────────────────────────────────────
function MembersTab() {
  const [members,  setMembers]  = useState<Member[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');
  const [removing, setRemoving] = useState<string | null>(null);

  const fetchMembers = useCallback(async () => {
    try {
      setLoading(true);
      const token = await AsyncStorage.getItem('token');
      if (!token) { router.replace('/sign-in'); return; }
      const data = await getMembers(token);
      setMembers(data);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load members.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { fetchMembers(); }, [fetchMembers]));

  const handleRemove = (member: Member) => {
    Alert.alert(
      'Remove Member',
      `Remove ${member.display_name ?? member.email} from the apartment?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              setRemoving(member.id);
              const token = await AsyncStorage.getItem('token');
              if (!token) return;
              await removeMember(token, member.id);
              setMembers(prev => prev.filter(m => m.id !== member.id));
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Could not remove member.');
            } finally {
              setRemoving(null);
            }
          },
        },
      ],
    );
  };

  if (loading) {
    return <View style={styles.centered}><ActivityIndicator size="large" color="#1A1A1A" /></View>;
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={fetchMembers}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (members.length === 0) {
    return (
      <View style={styles.centered}>
        <Text style={styles.emptyTitle}>No members yet.</Text>
        <Text style={styles.emptySubtitle}>Residents who join via invite code will appear here.</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={members}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      renderItem={({ item }) => {
        const name     = item.display_name ?? item.email;
        const initials = name.split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 2);
        const isBeingRemoved = removing === item.id;

        return (
          <View style={styles.memberCard}>
            <View style={styles.memberAvatar}>
              <Text style={styles.memberAvatarText}>{initials}</Text>
            </View>
            <View style={styles.memberInfo}>
              <Text style={styles.memberName}>{name}</Text>
              {item.apartment_number ? (
                <Text style={styles.memberSub}>Unit {item.apartment_number}</Text>
              ) : (
                <Text style={styles.memberSub}>{item.email}</Text>
              )}
            </View>
            <TouchableOpacity
              style={[styles.removeButton, isBeingRemoved && styles.removeButtonDisabled]}
              onPress={() => handleRemove(item)}
              disabled={isBeingRemoved}
              activeOpacity={0.7}
            >
              {isBeingRemoved
                ? <ActivityIndicator size="small" color="#C62828" />
                : <Text style={styles.removeButtonText}>Remove</Text>
              }
            </TouchableOpacity>
          </View>
        );
      }}
    />
  );
}

// ── Main admin layout ──────────────────────────────────────────────
export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState<AdminTab>('members');

  const handleLogout = () => {
    Alert.alert(
      'Log Out',
      'Are you sure you want to log out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: async () => {
            await AsyncStorage.removeItem('token');
            router.replace('/');
          },
        },
      ],
    );
  };

  const tabs: { key: AdminTab; label: string }[] = [
    { key: 'members', label: 'Members' },
    { key: 'post',    label: 'Post'    },
    { key: 'notices', label: 'Notices' },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Admin</Text>
        <TouchableOpacity onPress={handleLogout} activeOpacity={0.7}>
          <Text style={styles.logoutText}>Log out</Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      <View style={styles.content}>
        {activeTab === 'members' && <MembersTab />}
        {activeTab === 'notices' && <NoticesScreen />}
      </View>

      {/* Bottom Nav */}
      <SafeAreaView edges={['bottom']} style={styles.navWrapper}>
        <View style={styles.navbar}>
          {tabs.map(({ key, label }) => {
            const isActive = activeTab === key;
            return (
              <TouchableOpacity
                key={key}
                style={styles.tab}
                onPress={() =>
                  key === 'post'
                    ? router.push('/create-post?isNotice=true')
                    : setActiveTab(key)
                }
                activeOpacity={0.7}
              >
                <View style={[styles.iconWrap, isActive && styles.iconWrapActive]}>
                  {key === 'members' && <MembersIcon active={isActive} />}
                  {key === 'post'    && <PostIcon    active={false}    />}
                  {key === 'notices' && <NoticesIcon active={isActive} />}
                </View>
                <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaView>
  );
}

// ── Styles ─────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F5F5' },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  title:      { fontSize: 22, fontWeight: '700', color: '#1A1A1A', letterSpacing: -0.3 },
  logoutText: { fontSize: 14, fontWeight: '600', color: '#C62828' },

  content: { flex: 1 },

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
  emptyTitle:      { fontSize: 17, fontWeight: '700', color: '#1A1A1A' },
  emptySubtitle:   { fontSize: 14, color: '#999999', textAlign: 'center' },

  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  memberAvatar:     { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1A1A1A', justifyContent: 'center', alignItems: 'center' },
  memberAvatarText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  memberInfo:       { flex: 1 },
  memberName:       { fontSize: 15, fontWeight: '600', color: '#1A1A1A' },
  memberSub:        { fontSize: 13, color: '#999999', marginTop: 2 },

  removeButton:         { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10, borderWidth: 1.5, borderColor: '#C62828', minWidth: 72, alignItems: 'center' },
  removeButtonDisabled: { borderColor: '#E5E5EA' },
  removeButtonText:     { fontSize: 13, fontWeight: '600', color: '#C62828' },

  navWrapper: { backgroundColor: '#FFFFFF' },
  navbar:     { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#E5E5EA', paddingTop: 8, paddingBottom: 4, paddingHorizontal: 4 },
  tab:        { flex: 1, alignItems: 'center', gap: 3 },

  iconWrap:       { width: 44, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  iconWrapActive: { backgroundColor: '#EBEBEB' },

  tabLabel:       { fontSize: 11, color: '#ADADAD', fontWeight: '500' },
  tabLabelActive: { color: '#1A1A1A' },
});
