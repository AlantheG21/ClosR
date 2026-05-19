import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import Svg, { Rect, Path } from 'react-native-svg';
import { styles } from '../styles/_index.styles';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:3000';


const LockIcon = () => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="#ccc" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
    <Rect x="3" y="11" width="18" height="11" rx="2" />
    <Path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </Svg>
);

export default function InviteCodeScreen() {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleJoin = async () => {
    if (!code) return;
    setLoading(true);
    setError('');

    try {
      const res = await fetch(`${API_URL}/api/validate-invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim() }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? 'Invalid invite code.');
        return;
      }

      router.push({
        pathname: '/welcome/welcome',
        params: { apartmentId: data.apartment.id, apartmentName: data.apartment.name },
      });
    } catch (e) {
      setError('Could not connect. Check your connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor="#111" />
      <View style={styles.container}>

        <View style={styles.iconWrapper}>
          <LockIcon />
        </View>

        <Text style={styles.title}>This community{'\n'}is invite-only</Text>
        <Text style={styles.subtitle}>
          Enter your invite code to{'\n'}access your building.
        </Text>

        <View style={styles.inputSection}>
          <Text style={styles.label}>ENTER YOUR CODE</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. MAPLE-4829"
            placeholderTextColor="#555"
            value={code}
            onChangeText={setCode}
            autoCapitalize="characters"
            autoCorrect={false}
          />
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.button, (!code || loading) && styles.buttonDisabled]}
          onPress={handleJoin}
          activeOpacity={0.85}
          disabled={!code || loading}
        >
          {loading
            ? <ActivityIndicator size="small" color="#111" />
            : <Text style={[styles.buttonText, !code && styles.buttonTextDisabled]}>Join community</Text>
          }
        </TouchableOpacity>

        <Text style={styles.footer}>No account needed to get started</Text>
      </View>
    </SafeAreaView>
  );
}