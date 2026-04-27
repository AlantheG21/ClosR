import React from 'react';
import { render, waitFor, fireEvent } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PublicProfileScreen from '../app/profile/[id]';
import * as authFetch from '../frontend_fetch/auth';

// ─── Mock External Dependencies ──────────────────────────────────────────────

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
}));

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: '123' }),
  useRouter: () => ({ back: mockBack }),
}));

jest.mock('../frontend_fetch/auth', () => ({
  getUserProfile: jest.fn(),
}));

// Mock the BackButton component to avoid nested navigation errors in tests
jest.mock('../components/BackButton', () => {
  const { Text } = require('react-native');
  return () => <Text>Back</Text>;
});

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe('PublicProfileScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows loading indicator initially', () => {
    // Keep the promise unresolved to check the loading state
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue('fake-token');
    (authFetch.getUserProfile as jest.Mock).mockReturnValue(new Promise(() => {}));

    const { getByTestId } = render(<PublicProfileScreen />);

    // React Native ActivityIndicator automatically gets the 'ActivityIndicator' accessibility role
    expect(getByTestId('ActivityIndicator')).toBeTruthy(); // Make sure to add testID="ActivityIndicator" to your component if this fails
  });

  it('displays "User not found" if profile fetch returns null', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue('fake-token');
    (authFetch.getUserProfile as jest.Mock).mockResolvedValue(null);

    const { getByText } = render(<PublicProfileScreen />);

    await waitFor(() => {
      expect(getByText('User not found')).toBeTruthy();
    });
  });

  it('renders profile data successfully', async () => {
    const mockProfile = {
      id: '123',
      email: 'test@test.com',
      display_name: 'John Doe',
      apartment_number: '4B',
      residents_count: 2,
      interests: 'Gaming',
    };

    (AsyncStorage.getItem as jest.Mock).mockResolvedValue('fake-token');
    (authFetch.getUserProfile as jest.Mock).mockResolvedValue(mockProfile);

    const { getByText } = render(<PublicProfileScreen />);

    await waitFor(() => {
      expect(getByText('John Doe')).toBeTruthy();
      expect(getByText('Apt: 4B')).toBeTruthy();
      expect(getByText('Gaming')).toBeTruthy();
    });
  });

  it('calls router.back() when the background overlay is pressed', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue('fake-token');
    (authFetch.getUserProfile as jest.Mock).mockResolvedValue(null);

    const { getByText, getByTestId } = render(<PublicProfileScreen />);

    await waitFor(() => {
      expect(getByText('User not found')).toBeTruthy();
    });

    // You will need to add testID="Overlay" to your outer Pressable in [id].tsx
    // <Pressable style={styles.overlay} testID="Overlay" onPress={() => router.back()}>
    const overlay = getByTestId('Overlay');
    fireEvent.press(overlay);

    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});