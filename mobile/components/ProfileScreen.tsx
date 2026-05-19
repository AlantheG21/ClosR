import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  ScrollView, StyleSheet, ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { getMe, updateProfile, deleteAccount, type UserProfile } from '@/frontend_fetch/auth';

export default function ProfileScreen() {
  const [profile, setProfile]     = useState<UserProfile | null>(null);
  const [editing, setEditing]     = useState(false);
  const [saving, setSaving]       = useState(false);
  const [loading, setLoading]     = useState(true);

  // editable draft
  const [name, setName]           = useState('');
  const [aptNum, setAptNum]       = useState('');
  const [residents, setResidents] = useState('');
  const [interests, setInterests] = useState('');

  useEffect(() => {
    loadProfile();
  }, []);

  async function loadProfile() {
    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) return;
      const data = await getMe(token);
      setProfile(data);
      populateDraft(data);
    } finally {
      setLoading(false);
    }
  }

  function populateDraft(data: UserProfile) {
    setName(data.display_name ?? '');
    setAptNum(data.apartment_number ?? '');
    setResidents(data.residents_count != null ? String(data.residents_count) : '');
    setInterests(data.interests ?? '');
  }

  async function handleSave() {
    setSaving(true);
    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) return;
      const updated = await updateProfile(token, {
        display_name:     name.trim()     || null,
        apartment_number: aptNum.trim()   || null,
        residents_count:  residents.trim() ? parseInt(residents.trim(), 10) : null,
        interests:        interests.trim() || null,
      });
      setProfile(updated);
      populateDraft(updated);
      setEditing(false);
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  function handleCancel() {
    if (profile) populateDraft(profile);
    setEditing(false);
  }

  function handleLeaveApartment() {
    Alert.alert(
      'Leave Apartment',
      'Your account will be permanently deleted. To join another apartment in the future, you will need to register a new account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete My Account',
          style: 'destructive',
          onPress: async () => {
            try {
              const token = await AsyncStorage.getItem('token');
              if (!token) return;
              await deleteAccount(token);
              await AsyncStorage.removeItem('token');
              router.replace('/sign-up');
            } catch (e: any) {
              Alert.alert('Error', e.message ?? 'Failed to delete account.');
            }
          },
        },
      ],
    );
  }

  function handleLogout() {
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
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#1A1A1A" />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        {/* Avatar */}
        <View style={styles.avatarWrap}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(name || profile?.email?.split('@')[0] || '?')[0].toUpperCase()}
            </Text>
          </View>
          <Text style={styles.usernameText}>{name || profile?.email?.split('@')[0] || '—'}</Text>
          <Text style={styles.emailText}>{profile?.email}</Text>
        </View>

        {/* Card */}
        <View style={styles.card}>

          <Field
            label="Name"
            value={editing ? name : (profile?.display_name ?? '—')}
            editing={editing}
            onChangeText={setName}
            placeholder="Your full name"
          />
          <Divider />
          <Field
            label="Apartment Number"
            value={editing ? aptNum : (profile?.apartment_number ?? '—')}
            editing={editing}
            onChangeText={setAptNum}
            placeholder="e.g. 4B"
          />
          <Divider />
          <Field
            label="People Residing"
            value={editing ? residents : (profile?.residents_count != null ? String(profile.residents_count) : '—')}
            editing={editing}
            onChangeText={setResidents}
            placeholder="e.g. 3"
            keyboardType="numeric"
          />
          <Divider />
          <Field
            label="Interests"
            value={editing ? interests : (profile?.interests ?? '—')}
            editing={editing}
            onChangeText={setInterests}
            placeholder="e.g. hiking, cooking, movies"
            multiline
          />
        </View>

        {/* Buttons */}
        {editing ? (
          <View style={styles.row}>
            <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel} activeOpacity={0.7}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveBtn} onPress={handleSave} activeOpacity={0.7} disabled={saving}>
              {saving
                ? <ActivityIndicator size="small" color="#FFF" />
                : <Text style={styles.saveText}>Save</Text>
              }
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <TouchableOpacity style={styles.editBtn} onPress={() => setEditing(true)} activeOpacity={0.7}>
              <Text style={styles.editText}>Edit Profile</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.7}>
              <Text style={styles.logoutText}>Log Out</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.leaveBtn} onPress={handleLeaveApartment} activeOpacity={0.7}>
              <Text style={styles.leaveText}>Leave Apartment</Text>
            </TouchableOpacity>
          </>
        )}

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ── Sub-components ──────────────────────────────────────────────────

function Field({
  label, value, editing, onChangeText, placeholder, keyboardType, multiline,
}: {
  label: string;
  value: string;
  editing: boolean;
  onChangeText: (t: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric';
  multiline?: boolean;
}) {
  return (
    <View style={fieldStyles.wrap}>
      <Text style={fieldStyles.label}>{label}</Text>
      {editing ? (
        <TextInput
          style={[fieldStyles.input, multiline && fieldStyles.multiline]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#ADADAD"
          keyboardType={keyboardType ?? 'default'}
          multiline={multiline}
        />
      ) : (
        <Text style={fieldStyles.value}>{value}</Text>
      )}
    </View>
  );
}

const Divider = () => <View style={{ height: 1, backgroundColor: '#F0F0F0', marginHorizontal: 16 }} />;

// ── Styles ──────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  scroll: {
  padding: 25
},
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center' },

  avatarWrap:  { alignItems: 'center', marginBottom: 24 },
  avatar:      { width: 72, height: 72, borderRadius: 36, backgroundColor: '#1A1A1A', justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  avatarText:  { fontSize: 28, fontWeight: '700', color: '#FFF' },
  usernameText: { fontSize: 18, fontWeight: '700', color: '#1A1A1A', marginBottom: 4 },
  emailText:   { fontSize: 14, color: '#6B6B6B', fontWeight: '500' },

card: {
  width: '100%',              // 🔥 makes it wider
  alignSelf: 'center',       // center it nicely

  backgroundColor: '#FFF',
  borderRadius: 20,          // slightly smoother

  padding: 20,               // 🔥 THIS is key → makes it bigger inside
  margin: 20,

  shadowColor: '#000',
  shadowOpacity: 0.08,       // slightly stronger shadow
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 4,
},

  editBtn:     { backgroundColor: '#1A1A1A', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  editText:    { color: '#FFF', fontWeight: '700', fontSize: 15 },

  row:         { flexDirection: 'row', gap: 12 },
  cancelBtn:   { flex: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center', backgroundColor: '#F0F0F0' },
  cancelText:  { fontWeight: '600', fontSize: 15, color: '#1A1A1A' },
  saveBtn:     { flex: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center', backgroundColor: '#1A1A1A' },
  saveText:    { color: '#FFF', fontWeight: '700', fontSize: 15 },

  logoutBtn:   { marginTop: 12, borderRadius: 12, paddingVertical: 14, alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1.5, borderColor: '#C62828' },
  logoutText:  { color: '#C62828', fontWeight: '700', fontSize: 15 },

  leaveBtn:    { marginTop: 12, borderRadius: 12, paddingVertical: 14, alignItems: 'center', backgroundColor: '#FFF', borderWidth: 1.5, borderColor: '#888' },
  leaveText:   { color: '#888', fontWeight: '600', fontSize: 15 },
});

const fieldStyles = StyleSheet.create({
  wrap:      { paddingHorizontal: 16, paddingVertical: 14 },
  label:     { fontSize: 12, fontWeight: '600', color: '#ADADAD', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 },
  value:     { fontSize: 15, color: '#1A1A1A', fontWeight: '500' },
  input:     { fontSize: 15, color: '#1A1A1A', borderBottomWidth: 1, borderBottomColor: '#E5E5EA', paddingVertical: 4 },
  multiline: { minHeight: 60, textAlignVertical: 'top' },
});
