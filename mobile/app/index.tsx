import React, { useEffect } from 'react';
import { View, Text, StyleSheet, SafeAreaView, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import CustomButton from '@/components/CustomButton'; // Importing our new component!

export default function WelcomeScreen() {
  const [isCheckingSession, setIsCheckingSession] = React.useState(true);

  useEffect(() => {
    const startSession = async () => {
      try {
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
        <ActivityIndicator size="large" color="#000000" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>

        <View style={styles.headerContainer}>
          <Text style={styles.title}>ClosR</Text>
          <Text style={styles.subtitle}>
            Connect with your community, instantly.
          </Text>
        </View>

        {/* Clean, abstracted buttons! */}
        <View style={styles.buttonContainer}>
          <CustomButton
            title="Sign In"
            variant="primary"
            onPress={() => router.push('/sign-in')}
          />
          <CustomButton
            title="Sign Up"
            variant="secondary"
            onPress={() => router.push('/sign-up')}
          />
        </View>

      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFFFFF' },
  content: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 24, paddingVertical: 48 },
  headerContainer: { marginTop: '30%', alignItems: 'center' },
  title: { fontSize: 52, fontWeight: '800', color: '#1A1A1A', letterSpacing: -1.5, marginBottom: 12 },
  subtitle: { fontSize: 16, color: '#666666', textAlign: 'center', fontWeight: '400' },
  buttonContainer: { width: '100%', gap: 16, marginBottom: 32 },
});