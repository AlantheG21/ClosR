import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import HomeLayout from '../app/Nav_layout';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getMe } from '@/frontend_fetch/auth';
import { router } from 'expo-router';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() }
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn()
}));

jest.mock('@/frontend_fetch/auth', () => ({
  getMe: jest.fn()
}));

// Mock the child components so we can just check if they are rendered
jest.mock('@/components/FeedScreen', () => {
  const { Text } = require('react-native');
  return () => <Text testID="feed-screen-mock">Feed Screen</Text>;
});
jest.mock('@/components/ProfileScreen', () => {
  const { Text } = require('react-native');
  return () => <Text testID="profile-screen-mock">Profile Screen</Text>;
});
jest.mock('@/components/CommunityChat', () => {
  const { Text } = require('react-native');
  return () => <Text testID="chat-screen-mock">Chat Screen</Text>;
});

describe('HomeLayout (app/Nav_layout.tsx)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('fetches user data and displays greeting on load', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce('valid_token');
    (getMe as jest.Mock).mockResolvedValueOnce({ display_name: 'Oscar', email: 'oscar@test.com' });

    const { getByText, findByText } = render(<HomeLayout />);

    const greeting = await findByText('Hi, Oscar');
    expect(greeting).toBeTruthy();
  });

  test('switches tabs and renders correct components', async () => {
        (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce('valid_token');
        (getMe as jest.Mock).mockResolvedValueOnce({ display_name: 'Oscar', email: 'test@test.com' });

        // Swap getByText for getAllByText
        const { getAllByText, getByTestId, queryByTestId } = render(<HomeLayout />);

        await waitFor(() => expect(getByTestId('feed-screen-mock')).toBeTruthy());

        // Grab all instances of "Chat" and click the last one (the bottom tab)
        const chatButtons = getAllByText('Chat');
        fireEvent.press(chatButtons[chatButtons.length - 1]);

        expect(getByTestId('chat-screen-mock')).toBeTruthy();
        expect(queryByTestId('feed-screen-mock')).toBeNull();

        // Do the same for "Profile"
        const profileButtons = getAllByText('Profile');
        fireEvent.press(profileButtons[profileButtons.length - 1]);

        expect(getByTestId('profile-screen-mock')).toBeTruthy();
        expect(queryByTestId('chat-screen-mock')).toBeNull();
  });

  test('clicking Post tab routes to /create-post instead of switching view', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce('valid_token');
    (getMe as jest.Mock).mockResolvedValueOnce({ display_name: 'Oscar', email: 'test@test.com' });

    const { getByText } = render(<HomeLayout />);

    // Press the Post tab
    fireEvent.press(getByText('Post'));

    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/create-post');
    });
  });
});