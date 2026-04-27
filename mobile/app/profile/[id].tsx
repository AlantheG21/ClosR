import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, Pressable } from 'react-native'; // Import Pressable
import { useLocalSearchParams, useRouter } from 'expo-router'; // Import useRouter
import AsyncStorage from '@react-native-async-storage/async-storage';

import { getUserProfile, UserProfile } from '@/frontend_fetch/auth';
import { default as BackButton } from '@/components/BackButton';
import ProfileHeader from '@/components/ProfileHeader';
import ProfileInfoCard from '@/components/ProfileInfoCard';
import { styles } from '@/styles/_profile.styles';

export default function PublicProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter(); // Initialize the router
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
    return (
      <View style={styles.overlay}>
        <ActivityIndicator size="large" color="#ffffff" testID="ActivityIndicator" />
      </View>
    );
  }

  if (!profile) {
    return (
      <Pressable style={styles.overlay} testID="Overlay" onPress={() => router.back()}>
        <Pressable style={styles.tile} onPress={(e) => e.stopPropagation()}>
          <View style={styles.closeButtonContainer}>
             <BackButton />
          </View>
          <Text style={styles.center}>User not found</Text>
        </Pressable>
      </Pressable>
    );
  }

  return (
    /* Outer Pressable triggers router.back() when the dark overlay is tapped */
    <Pressable style={styles.overlay} testID="Overlay" onPress={() => router.back()}>

      {/* Inner Pressable catches taps inside the white tile and stops them from closing the modal */}
      <Pressable style={styles.tile} onPress={(e) => e.stopPropagation()}>

        <View style={styles.closeButtonContainer}>
          <BackButton />
        </View>

        <ProfileHeader
          displayName={profile.display_name}
          apartmentNumber={profile.apartment_number}
        />

        <ProfileInfoCard
          interests={profile.interests}
          residentsCount={profile.residents_count}
        />

      </Pressable>
    </Pressable>
  );
}