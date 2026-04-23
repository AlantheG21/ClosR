import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { getMe } from '@/frontend_fetch/auth';
import ProfileScreen from '@/components/ProfileScreen';
import FeedScreen from '@/components/FeedScreen';
import CommunityChat from '@/components/CommunityChat';
import NoticesScreen from '@/components/NoticesScreen';

type Tab = 'feed' | 'chat' | 'notices' | 'profile' | 'post';

// ── Helpers ────────────────────────────────────────────────────────
function getInitials(name: string): string {
  return name
    .split(' ')
    .map(w => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

// ── Icons ──────────────────────────────────────────────────────────
const FeedIcon = ({ active }: { active: boolean }) => (
  <View style={{ width: 24, height: 24, justifyContent: 'center', gap: 4 }}>
    <View style={{ height: 2.5, backgroundColor: active ? '#1A1A1A' : '#ADADAD', borderRadius: 2 }} />
    <View style={{ height: 2.5, width: '70%', backgroundColor: active ? '#1A1A1A' : '#ADADAD', borderRadius: 2 }} />
    <View style={{ height: 2.5, width: '85%', backgroundColor: active ? '#1A1A1A' : '#ADADAD', borderRadius: 2 }} />
  </View>
);

const ChatIcon = ({ active }: { active: boolean }) => (
  <View style={{ width: 24, height: 24, justifyContent: 'center', alignItems: 'center' }}>
    <View style={{
      width: 20, height: 16, borderRadius: 8,
      borderWidth: 2, borderColor: active ? '#1A1A1A' : '#ADADAD',
      justifyContent: 'flex-end', alignItems: 'flex-start',
    }}>
      <View style={{
        width: 6, height: 5,
        borderRightWidth: 2, borderTopWidth: 2,
        borderColor: active ? '#1A1A1A' : '#ADADAD',
        marginLeft: 2, marginBottom: -4,
        transform: [{ rotate: '180deg' }],
      }} />
    </View>
  </View>
);

const NoticesIcon = ({ active }: { active: boolean }) => (
  <View style={{ width: 24, height: 24, justifyContent: 'center', alignItems: 'center' }}>
    <View style={{
      width: 14, height: 16, borderRadius: 7,
      borderWidth: 2, borderColor: active ? '#1A1A1A' : '#ADADAD',
      borderBottomLeftRadius: 0, borderBottomRightRadius: 0,
    }} />
    <View style={{ width: 6, height: 2, backgroundColor: active ? '#1A1A1A' : '#ADADAD', marginTop: 1 }} />
  </View>
);

const PostIcon = ({ active }: { active: boolean }) => (
  <View style={{ width: 24, height: 24, justifyContent: 'center', alignItems: 'center' }}>
    <View style={{
      width: 20, height: 20, borderRadius: 5,
      borderWidth: 2, borderColor: active ? '#1A1A1A' : '#ADADAD',
      justifyContent: 'center', alignItems: 'center',
    }}>
      <View style={{ width: 10, height: 2, backgroundColor: active ? '#1A1A1A' : '#ADADAD', borderRadius: 1 }} />
      <View style={{ width: 2, height: 10, backgroundColor: active ? '#1A1A1A' : '#ADADAD', borderRadius: 1, position: 'absolute' }} />
    </View>
  </View>
);

const ProfileIcon = ({ active }: { active: boolean }) => (
  <View style={{ width: 24, height: 24, justifyContent: 'center', alignItems: 'center', gap: 2 }}>
    <View style={{
      width: 10, height: 10, borderRadius: 5,
      borderWidth: 2, borderColor: active ? '#1A1A1A' : '#ADADAD',
    }} />
    <View style={{
      width: 16, height: 7, borderTopLeftRadius: 8, borderTopRightRadius: 8,
      borderWidth: 2, borderBottomWidth: 0, borderColor: active ? '#1A1A1A' : '#ADADAD',
    }} />
  </View>
);

// ── Content renderer ───────────────────────────────────────────────
// Add a new case here when Chat or Notices are implemented.
function renderContent(tab: Tab) {
  if (tab === 'profile') return <ProfileScreen />;
  if (tab === 'feed')    return <FeedScreen />;
  if (tab === 'chat')    return <CommunityChat />;
  if (tab === 'notices') return <NoticesScreen />;
  return <Text style={styles.emptyText}>No content yet.</Text>;
}

// ── Main Component ─────────────────────────────────────────────────
export default function HomeLayout() {
  const [activeTab, setActiveTab] = useState<Tab>('feed');
  const [username, setUsername] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchUser() {
      try {
        const token = await AsyncStorage.getItem('token');
        if (!token) { setUsername('Resident'); return; }
        const { display_name, email } = await getMe(token);
        setUsername(display_name || email.split('@')[0]);
      } catch (e) {
        setUsername('Resident');
      } finally {
        setLoading(false);
      }
    }
    fetchUser();
  }, []);

  const tabs: { key: Tab; label: string }[] = [
    { key: 'feed',    label: 'Feed'    },
    { key: 'chat',    label: 'Chat'    },
    { key: 'notices', label: 'Notices' },
    { key: 'post',    label: 'Post'    },
    { key: 'profile', label: 'Profile' },
  ];

  const displayName = username ?? '';
  const initials    = displayName ? getInitials(displayName) : '·';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>

      {/* Header */}
      <View style={styles.header}>
        <View>
          {loading ? (
            <ActivityIndicator size="small" color="#1A1A1A" />
          ) : (
            <Text style={styles.title}>Hi, {displayName}</Text>
          )}
        </View>
        <View style={styles.headerRight}>
          <View style={styles.residentBadge}>
            <Text style={styles.residentBadgeText}>✓ Verified</Text>
          </View>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
        </View>
      </View>

      {/* Sub-tab pills — hidden on Profile */}
      {activeTab !== 'profile' && (
        <View style={styles.pillRow}>
          {(['feed', 'chat', 'notices'] as Tab[]).map(t => (
            <TouchableOpacity
              key={t}
              style={[styles.pill, activeTab === t && styles.pillActive]}
              onPress={() => setActiveTab(t)}
              activeOpacity={0.7}
            >
              <Text style={[styles.pillText, activeTab === t && styles.pillTextActive]}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Content */}
      <View style={styles.content}>
        {renderContent(activeTab)}
      </View>

      {/* Verified Resident strip */}
      <View style={styles.verifiedStrip}>
        <View style={styles.verifiedDot} />
        <Text style={styles.verifiedText}>Verified Resident</Text>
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
                onPress={() => key === 'post' ? router.push('/create-post') : setActiveTab(key)}
                activeOpacity={0.7}
              >
                <View style={[styles.iconWrap, isActive && styles.iconWrapActive]}>
                  {key === 'feed'    && <FeedIcon    active={isActive} />}
                  {key === 'chat'    && <ChatIcon    active={isActive} />}
                  {key === 'notices' && <NoticesIcon active={isActive} />}
                  {key === 'post'    && <PostIcon    active={isActive} />}
                  {key === 'profile' && <ProfileIcon active={isActive} />}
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
    paddingTop: 16,
    paddingBottom: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E5EA',
  },
  title:       { fontSize: 22, fontWeight: '700', color: '#1A1A1A', letterSpacing: -0.3 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },

  residentBadge:     { backgroundColor: '#E6F9EE', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4 },
  residentBadgeText: { fontSize: 12, fontWeight: '600', color: '#1A9E50' },

  avatar:     { width: 36, height: 36, borderRadius: 18, backgroundColor: '#1A1A1A', justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

  pillRow:        { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E5E5EA' },
  pill:           { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 20, backgroundColor: '#F0F0F0' },
  pillActive:     { backgroundColor: '#1A1A1A' },
  pillText:       { fontSize: 14, fontWeight: '600', color: '#6B6B6B' },
  pillTextActive: { color: '#FFFFFF' },

  content:   { flex: 1},
  emptyText: { fontSize: 15, color: '#ADADAD' },

  verifiedStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E5E5EA' },
  verifiedDot:   { width: 8, height: 8, borderRadius: 4, backgroundColor: '#1A9E50' },
  verifiedText:  { fontSize: 12, fontWeight: '600', color: '#1A9E50' },

  navWrapper: { backgroundColor: '#FFFFFF' },
  navbar:     { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#E5E5EA', paddingTop: 8, paddingBottom: 4, paddingHorizontal: 4 },
  tab:        { flex: 1, alignItems: 'center', gap: 3 },

  iconWrap:       { width: 44, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  iconWrapActive: { backgroundColor: '#EBEBEB' },

  tabLabel:       { fontSize: 11, color: '#ADADAD', fontWeight: '500' },
  tabLabelActive: { color: '#1A1A1A' },
});