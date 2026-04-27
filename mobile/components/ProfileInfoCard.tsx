import React from 'react';
import { View, Text } from 'react-native';
import { styles } from '@/styles/_profile.styles';

type ProfileInfoCardProps = {
  interests: string | null;
  residentsCount: number | null;
};

export default function ProfileInfoCard({ interests, residentsCount }: ProfileInfoCardProps) {
  return (
    <View style={styles.infoCard}>
      <Text style={styles.label}>Interests</Text>
      <Text style={styles.value}>{interests || 'No interests added yet.'}</Text>

      <Text style={styles.label}>Residents in Apartment</Text>
      <Text style={styles.value}>{residentsCount || 'Not specified'}</Text>
    </View>
  );
}