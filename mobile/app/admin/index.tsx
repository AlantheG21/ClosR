import React from 'react';
import { View, Text, StyleSheet, SafeAreaView } from 'react-native';
import { Stack, router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CustomButton from '@/components/CustomButton';

export default function AdminDashboard() {
  const handleLogout = async () => {
    await AsyncStorage.removeItem('token');
    router.replace('/welcome/welcome');
  };

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.content}>
        <Text style={styles.title}>Admin Dashboard</Text>
        <Text style={styles.subtitle}>Manage your community</Text>
        <View style={styles.buttonWrapper}>
          <CustomButton title="Log Out" onPress={handleLogout} variant="primary" />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: '#FFFFFF' },
  content:       { flex: 1, paddingHorizontal: 24, paddingTop: 60, alignItems: 'center' },
  title:         { fontSize: 32, fontWeight: '800', color: '#1A1A1A', letterSpacing: -1, marginBottom: 8 },
  subtitle:      { fontSize: 16, color: '#666666', marginBottom: 48 },
  buttonWrapper: { width: '100%' },
});
