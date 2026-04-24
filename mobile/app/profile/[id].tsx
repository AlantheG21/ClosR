import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { getUserProfile, UserProfile } from '@/frontend_fetch/auth';
import { default as BackButton } from '@/components/BackButton';
import ProfileHeader from '@/components/ProfileHeader';
import ProfileInfoCard from '@/components/ProfileInfoCard';
import { styles } from '@/styles/_profile.styles';

export default function PublicProfileScreen() {
  // This [id] matches the file name [id].tsx
  const { id } = useLocalSearchParams<{ id: string }>();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const token = await AsyncStorage.getItem('token');
        if (token && id) {
          const data = await getUserProfile(token, id);
          setProfile(data);
        }
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, [id]);

  if (loading) {
    return <ActivityIndicator style={styles.center} size="large" />;
  }

  if (!profile) {
    return <Text style={styles.center}>User not found</Text>;
  }

  return (
    <View style={styles.container}>
      <BackButton />

      <ProfileHeader
        displayName={profile.display_name}
        apartmentNumber={profile.apartment_number}
      />

      <ProfileInfoCard
        interests={profile.interests}
        residentsCount={profile.residents_count}
      />
    </View>
  );
}