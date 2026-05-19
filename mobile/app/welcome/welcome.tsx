import React, { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { styles } from '../../styles/_welcome.styles';
import { Text, SafeAreaView } from 'react-native';
import CustomButton from '@/components/CustomButton';

export default function WelcomeScreen() {
  const { apartmentName } = useLocalSearchParams<{ apartmentName: string }>();
  const [isCheckingSession, setIsCheckingSession] = React.useState(true);

  useEffect(() => {
    const startSession = async () => {
      try {
        setTimeout(() => setIsCheckingSession(false), 1000);
      } catch (error) {
        console.error('Session check failed', error);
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
            {apartmentName
              ? `Welcome to ${apartmentName}.`
              : 'Connect with your community, instantly.'}
          </Text>
        </View>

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
