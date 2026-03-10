import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, ActivityIndicator } from 'react-native';

export default function WelcomeScreen({ navigation }) {
  const [isCheckingSession, setIsCheckingSession] = React.useState(true);

  // ─── Start Session Check ──────────────────────────────────────────────
  useEffect(() => {
    const startSession = async () => {
      try {
        // Simulate checking for an existing JWT token or secure session
        // const token = await SecureStore.getItemAsync('userToken');
        // if (token) navigation.replace('CommunityFeed');

        // Artificial delay for UI demonstration
        setTimeout(() => setIsCheckingSession(false), 1000);
      } catch (error) {
        console.error("Session check failed", error);
        setIsCheckingSession(false);
      }
    };

    startSession();
  }, []);

  if (isCheckingSession) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  // ─── Main UI ─────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>

        {/* App Logo & Welcome Text */}
        <View style={styles.headerContainer}>
          <Text style={styles.title}>ClosR</Text>
          <Text style={styles.subtitle}>
            Connect with your community, instantly.
          </Text>
        </View>

        {/* Authentication Action Buttons */}
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={[styles.button, styles.signInButton]}
            onPress={() => navigation.navigate('SignIn')}
            activeOpacity={0.8}
          >
            <Text style={styles.signInText}>Sign In</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, styles.signUpButton]}
            onPress={() => navigation.navigate('SignUp')}
            activeOpacity={0.8}
          >
            <Text style={styles.signUpText}>Sign Up</Text>
          </TouchableOpacity>
        </View>

      </View>
    </SafeAreaView>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF', // Clean white background
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 48,
  },
  headerContainer: {
    marginTop: '30%',
    alignItems: 'center',
  },
  title: {
    fontSize: 52,
    fontWeight: '800',
    color: '#1A1A1A',
    letterSpacing: -1.5,
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 16,
    color: '#666666',
    textAlign: 'center',
    fontWeight: '400',
  },
  buttonContainer: {
    width: '100%',
    gap: 16,
    marginBottom: 32,
  },
  button: {
    width: '100%',
    height: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  signInButton: {
    backgroundColor: '#000000', // High contrast, elegant dark button
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  signInText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  signUpButton: {
    backgroundColor: '#F2F2F7', // Soft gray for secondary action
    borderWidth: 1,
    borderColor: '#E5E5EA',
  },
  signUpText: {
    color: '#1A1A1A',
    fontSize: 18,
    fontWeight: '600',
  },
});