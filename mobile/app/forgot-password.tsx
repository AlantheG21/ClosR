import React, { useState } from 'react';
import {
  View, Text, TextInput, StyleSheet,
  KeyboardAvoidingView, Platform, Alert,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, router } from 'expo-router';
import CustomButton from '@/components/CustomButton';
import BackButton from '@/components/BackButton';
import { forgotPassword, resetPassword } from '@/frontend_fetch/auth';

export default function ForgotPasswordScreen() {
  const insets = useSafeAreaInsets();
  const [email, setEmail]               = useState('');
  const [step, setStep]                 = useState<'request' | 'reset'>('request');
  const [token, setToken]               = useState('');
  const [newPassword, setNewPassword]   = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState('');

  const handleRequestCode = async () => {
    if (!email.trim()) {
      setError('Enter your email address.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await forgotPassword(email);
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!token.trim()) {
      setError('Enter the code sent to your email.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await resetPassword(email, token, newPassword);
      Alert.alert('Success', 'Your password has been updated. Please sign in.', [
        { text: 'OK', onPress: () => router.replace('/sign-in') },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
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
          <BackButton />

          <View style={styles.headerContainer}>
            <Text style={styles.title}>Forgot Password</Text>
            <Text style={styles.subtitle}>
              {step === 'request'
                ? 'Enter your email to receive a reset code'
                : `Enter the code sent to ${email}`}
            </Text>
          </View>

          <View style={styles.formContainer}>
            {step === 'request' && (
              <TextInput
                style={styles.input}
                placeholder="Email"
                placeholderTextColor="#999"
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
              />
            )}

            {step === 'reset' && (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="Reset Code"
                  placeholderTextColor="#999"
                  autoCapitalize="none"
                  keyboardType="number-pad"
                  value={token}
                  onChangeText={setToken}
                />
                <TextInput
                  style={styles.input}
                  placeholder="New Password"
                  placeholderTextColor="#999"
                  secureTextEntry
                  value={newPassword}
                  onChangeText={setNewPassword}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Confirm New Password"
                  placeholderTextColor="#999"
                  secureTextEntry
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                />
              </>
            )}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <View style={styles.buttonWrapper}>
              <CustomButton
                title={
                  loading
                    ? step === 'request' ? 'Sending Code...' : 'Updating...'
                    : step === 'request' ? 'Send Reset Code' : 'Update Password'
                }
                onPress={step === 'request' ? handleRequestCode : handleResetPassword}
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
  errorText:       { color: '#C62828', fontSize: 14, marginBottom: 16, textAlign: 'center' },
  buttonWrapper:   { marginTop: 24 },
});
