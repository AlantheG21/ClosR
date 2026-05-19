import React from 'react';
import { TouchableOpacity, Text, View, StyleSheet } from 'react-native';
import { router } from 'expo-router';

interface BackButtonProps {
  onPress?: () => void;
}

export default function BackButton({ onPress }: BackButtonProps) {
  const handlePress = onPress ?? (() => {
    if (router.canGoBack()) router.back();
  });

  return (
    <TouchableOpacity
      style={styles.backButton}
      onPress={handlePress}
      activeOpacity={0.7}
    >
      <View style={styles.innerContainer}>
        <Text style={styles.arrowText}>←</Text>
        <Text style={styles.backText}>Back</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  backButton: {
    marginBottom: 32,
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingRight: 16,
  },
  innerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  arrowText: {
    fontSize: 18,
    color: '#666666',
    fontWeight: '500',
    marginRight: 6,
    transform: [{ translateY: -3 }],
  },
  backText: {
    fontSize: 16,
    color: '#666666',
    fontWeight: '500'
  },
});