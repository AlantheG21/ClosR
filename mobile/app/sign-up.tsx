import React, { useState } from 'react';
import {
  View, Text, TextInput, StyleSheet,
  KeyboardAvoidingView, Platform, Alert,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, router } from 'expo-router';
import CustomButton from '@/components/CustomButton';
import BackButton from '@/components/BackButton';
import { registerUser, verifyEmail } from '@/frontend_fetch/auth';

export default function SignUpScreen() {
  const insets = useSafeAreaInsets();
  const [username, setUsername]   = useState('');
  const [email, setEmail]         = useState('');
  const [password, setPassword]   = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [code, setCode]           = useState('');
  const [step, setStep]           = useState<'register' | 'confirm'>('register');
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');

  const handleRegister = async () => {
    if (!username.trim() || !email.trim() || !password || !inviteCode.trim()) {
      setError('Enter username, email, password, and invite code.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      // registerUser sends email + inviteCode to backend, which emails a code
      await registerUser(email, password, inviteCode);
      setStep('confirm');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  const handleBack = () => {
    if (step === 'confirm') {
      setUsername('');
      setEmail('');
      setPassword('');
      setInviteCode('');
      setCode('');
      setError('');
      setStep('register');
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const handleConfirm = async () => {
    if (!code.trim()) {
      setError('Enter the verification code sent to your email.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      // verifyEmail sends email + code + password + inviteCode so the backend
      // can hash the password and create the user in one step
      await verifyEmail(email, code, password, inviteCode, username.trim());
      Alert.alert('Success', 'Account created! Please sign in.');
      router.push('/sign-in');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaProvider>
      <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Stack.Screen options={{ headerShown: false }} />
        <KeyboardAvoidingView
          style={styles.content}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <BackButton onPress={handleBack} />

          <View style={styles.headerContainer}>
            <Text style={styles.title}>Create Account</Text>
            <Text style={styles.subtitle}>Join your community today</Text>
          </View>

          <View style={styles.formContainer}>
            {step === 'register' && (
              <>
                <TextInput style={styles.input} placeholder="Username"
                  placeholderTextColor="#999" autoCapitalize="none"
                  value={username} onChangeText={setUsername} />
                <TextInput style={styles.input} placeholder="Email"
                  placeholderTextColor="#999" keyboardType="email-address"
                  autoCapitalize="none" value={email} onChangeText={setEmail} />
                <TextInput style={styles.input} placeholder="Password"
                  placeholderTextColor="#999" secureTextEntry
                  value={password} onChangeText={setPassword} />
                <TextInput style={styles.input} placeholder="Invite Code"
                  placeholderTextColor="#999" autoCapitalize="characters"
                  value={inviteCode} onChangeText={setInviteCode} />
              </>
            )}

            {step === 'confirm' && (
              <>
                <Text style={styles.confirmText}>
                  Enter the verification code sent to {email}
                </Text>
                <TextInput style={styles.input} placeholder="Verification Code"
                  placeholderTextColor="#999" autoCapitalize="none"
                  keyboardType="number-pad" value={code} onChangeText={setCode} />
              </>
            )}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <View style={styles.buttonWrapper}>
              <CustomButton
                title={
                  loading
                    ? step === 'register' ? 'Sending Code...' : 'Confirming...'
                    : step === 'register' ? 'Create Account' : 'Confirm'
                }
                onPress={step === 'register' ? handleRegister : handleConfirm}
                variant="primary"
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: '#FFFFFF' },
  content:         { flex: 1, paddingHorizontal: 24, paddingTop: 20 },
  headerContainer: { marginBottom: 40 },
  title:           { fontSize: 36, fontWeight: '800', color: '#1A1A1A', letterSpacing: -1, marginBottom: 8 },
  subtitle:        { fontSize: 16, color: '#666666' },
  formContainer:   { width: '100%' },
  input:           { height: 56, backgroundColor: '#F2F2F7', borderRadius: 16, paddingHorizontal: 16, fontSize: 16, color: '#1A1A1A', marginBottom: 16 },
  confirmText:     { fontSize: 16, color: '#666666', marginBottom: 16, textAlign: 'center' },
  errorText:       { color: '#C62828', fontSize: 14, marginBottom: 16, textAlign: 'center' },
  buttonWrapper:   { marginTop: 24 },
});