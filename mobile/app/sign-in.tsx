import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack, router, useNavigation } from 'expo-router';
import { CommonActions } from '@react-navigation/native';
import CustomButton from '@/components/CustomButton';
import BackButton from '@/components/BackButton';
import { loginUser } from '@/frontend_fetch/auth';

type Role = 'tenant' | 'admin';

export default function SignInScreen() {
  const navigation = useNavigation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<Role>('tenant');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = async () => {
    if (!email.trim() || !password) {
      setError('Enter both email and password.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await loginUser(email, password);
      if (data.role !== selectedRole) {
        setError(`This account is not registered as ${selectedRole}.`);
        return;
      }
      await AsyncStorage.setItem('token', data.token);
      navigation.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: data.role === 'admin' ? 'admin' : '(tabs)' }],
        })
      );
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Could not connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView
        style={styles.content}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <BackButton />

        <View style={styles.headerContainer}>
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>Sign in to continue to ClosR</Text>
        </View>

        <View style={styles.roleToggle}>
          <TouchableOpacity
            style={[styles.roleButton, selectedRole === 'tenant' && styles.roleButtonActive]}
            onPress={() => { setSelectedRole('tenant'); setError(''); }}
          >
            <Text style={[styles.roleButtonText, selectedRole === 'tenant' && styles.roleButtonTextActive]}>
              Tenant
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.roleButton, selectedRole === 'admin' && styles.roleButtonActive]}
            onPress={() => { setSelectedRole('admin'); setError(''); }}
          >
            <Text style={[styles.roleButtonText, selectedRole === 'admin' && styles.roleButtonTextActive]}>
              Admin
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.formContainer}>
          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="#999"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#999"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <TouchableOpacity style={styles.forgotPassword} onPress={() => router.push('/forgot-password')}>
            <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
          </TouchableOpacity>

          <View style={styles.buttonWrapper}>
            <CustomButton
              title={loading ? 'Signing In...' : 'Sign In'}
              onPress={handleSignIn}
              variant="primary"
            />
          </View>

          <TouchableOpacity style={styles.signUpLink} onPress={() => router.replace('/sign-up')}>
            <Text style={styles.signUpLinkText}>
              Don't have an account? <Text style={styles.signUpLinkBold}>Sign Up</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:             { flex: 1, backgroundColor: '#FFFFFF' },
  content:               { flex: 1, paddingHorizontal: 24, paddingTop: 20 },
  headerContainer:       { marginBottom: 32 },
  title:                 { fontSize: 36, fontWeight: '800', color: '#1A1A1A', letterSpacing: -1, marginBottom: 8 },
  subtitle:              { fontSize: 16, color: '#666666' },
  roleToggle:            { flexDirection: 'row', backgroundColor: '#F2F2F7', borderRadius: 16, padding: 4, marginBottom: 24 },
  roleButton:            { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 12 },
  roleButtonActive:      { backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, elevation: 2 },
  roleButtonText:        { fontSize: 15, fontWeight: '600', color: '#999999' },
  roleButtonTextActive:  { color: '#1A1A1A' },
  formContainer:         { width: '100%' },
  input:                 { height: 56, backgroundColor: '#F2F2F7', borderRadius: 16, paddingHorizontal: 16, fontSize: 16, color: '#1A1A1A', marginBottom: 16 },
  forgotPassword:        { alignSelf: 'center', marginBottom: 32 },
  forgotPasswordText:    { color: '#666666', fontSize: 14, fontWeight: '500' },
  errorText:             { color: '#C62828', fontSize: 14, marginBottom: 16, textAlign: 'center' },
  buttonWrapper:         { marginTop: 8 },
  signUpLink:            { marginTop: 24, alignSelf: 'center' },
  signUpLinkText:        { fontSize: 14, color: '#666666' },
  signUpLinkBold:        { color: '#1A1A1A', fontWeight: '700' },
});
