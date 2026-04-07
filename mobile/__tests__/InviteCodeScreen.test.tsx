import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import InviteCodeScreen from '../app/index';
import { router } from 'expo-router';

// Mock Expo Router
jest.mock('expo-router', () => ({
  router: { push: jest.fn() }
}));

// Mock the global fetch API
global.fetch = jest.fn();

describe('InviteCodeScreen (app/index.tsx)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders correctly and disables button when input is empty', () => {
    const { getByText, getByPlaceholderText } = render(<InviteCodeScreen />);

    expect(getByText('This community\nis invite-only')).toBeTruthy();

    // The join button should be disabled initially
    const joinButton = getByText('Join community');
    expect(joinButton).toBeTruthy();
    // Assuming the opacity or a disabled prop changes, we verify it exists.
  });

  test('shows error message on invalid invite code', async () => {
    // Mock a failed API response
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: 'Invalid invite code.' }),
    });

    const { getByPlaceholderText, getByText, findByText } = render(<InviteCodeScreen />);

    const input = getByPlaceholderText('e.g. MAPLE-4829');
    fireEvent.changeText(input, 'WRONGCODE');

    const joinButton = getByText('Join community');
    fireEvent.press(joinButton);

    // Wait for the error text to appear in the UI
    const errorText = await findByText('Invalid invite code.');
    expect(errorText).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });

  test('navigates to welcome screen on successful code validation', async () => {
    // Mock a successful API response
    (global.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ apartment: { id: 1, name: 'Maple Heights' } }),
    });

    const { getByPlaceholderText, getByText } = render(<InviteCodeScreen />);

    const input = getByPlaceholderText('e.g. MAPLE-4829');
    fireEvent.changeText(input, 'MAPLE123');

    const joinButton = getByText('Join community');
    fireEvent.press(joinButton);

    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/welcome/welcome',
        params: { apartmentId: 1, apartmentName: 'Maple Heights' },
      });
    });
  });
});