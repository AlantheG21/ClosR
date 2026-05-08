import React from 'react';
import { View, Text } from 'react-native';
import { styles } from '@/styles/_profile.styles';

type ProfileHeaderProps = {
  displayName: string | null;
  apartmentNumber: string | null;
};

export default function ProfileHeader({ displayName, apartmentNumber }: ProfileHeaderProps) {
  const initials = displayName?.substring(0, 2).toUpperCase() || '??';
  const name = displayName || 'Resident';

  return (
    <View style={styles.header}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initials}</Text>
      </View>
      <Text style={styles.name}>{name}</Text>
      {apartmentNumber && (
        <Text style={styles.details}>Apt: {apartmentNumber}</Text>
      )}
    </View>
  );
}