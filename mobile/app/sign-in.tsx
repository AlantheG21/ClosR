import React, { useState } from 'react';
import { View, Text, TextInput, StyleSheet, SafeAreaView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { Stack } from 'expo-router';
import CustomButton from '@/components/CustomButton';
import BackButton from '@/components/BackButton';

export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSignIn = () => {
    console.log("Signing in with", email, password);
  };

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      <KeyboardAvoidingView
        style={styles.content}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {/* Abstracted Back Button */}
        <BackButton />

        <View style={styles.headerContainer}>
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>Sign in to continue to ClosR</Text>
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

          <TouchableOpacity style={styles.forgotPassword}>
            <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
          </TouchableOpacity>

          <View style={styles.buttonWrapper}>
            <CustomButton title="Sign In" onPress={handleSignIn} variant="primary" />
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { flex: 1, paddingHorizontal: 24, paddingTop: 20 },
  headerContainer: { marginBottom: 40 },
  title: { fontSize: 36, fontWeight: '800', color: '#1A1A1A', letterSpacing: -1, marginBottom: 8 },
  subtitle: { fontSize: 16, color: '#666666' },
  formContainer: { width: '100%' },
  input: { height: 56, backgroundColor: '#F2F2F7', borderRadius: 16, paddingHorizontal: 16, fontSize: 16, color: '#1A1A1A', marginBottom: 16 },
  forgotPassword: { alignSelf: 'center', marginBottom: 32 },
  forgotPasswordText: { color: '#666666', fontSize: 14, fontWeight: '500' },

  buttonWrapper: { marginTop: 8 },
});