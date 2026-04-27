import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import SignUpScreen from '../app/sign-up';
import { router } from 'expo-router';
import * as auth from '@/frontend_fetch/auth';
import { Alert } from 'react-native';

jest.mock('react-native-safe-area-context', () => {
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  return {
    SafeAreaProvider: jest.fn().mockImplementation(({ children }) => children),
    SafeAreaConsumer: jest.fn().mockImplementation(({ children }) => children(inset)),
    useSafeAreaInsets: jest.fn().mockReturnValue(inset),
  };
});

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  Stack: { Screen: () => null } // Mock Expo Router Stack
}));

// Spy on React Native's Alert
jest.spyOn(Alert, 'alert');

// Mock your auth fetch functions
jest.mock('@/frontend_fetch/auth', () => ({
  registerUser: jest.fn(),
  verifyEmail: jest.fn(),
}));

describe('SignUpScreen (app/sign-up.tsx)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('shows error if fields are missing on step 1', async () => {
      // Add getAllByText here
      const { getAllByText, findByText } = render(<SignUpScreen />);

      // Grab all instances and press the last one
      const createButtons = getAllByText('Create Account');
      fireEvent.press(createButtons[createButtons.length - 1]);

      const errorMsg = await findByText('Enter username, email, password, and invite code.');
      expect(errorMsg).toBeTruthy();
    });

    test('successfully transitions to confirm step and verifies code', async () => {
        (auth.registerUser as jest.Mock).mockResolvedValueOnce('Verification code sent');
        (auth.verifyEmail as jest.Mock).mockResolvedValueOnce('User registered successfully');

        // Make sure getAllByText is extracted here
        const { getByPlaceholderText, getAllByText, getByText, findByText } = render(<SignUpScreen />);

        // Fill out Registration
        fireEvent.changeText(getByPlaceholderText('Username'), 'Oscar');
        fireEvent.changeText(getByPlaceholderText('Email'), 'test@test.com');
        fireEvent.changeText(getByPlaceholderText('Password'), 'password123');
        fireEvent.changeText(getByPlaceholderText('Invite Code'), 'MAPLE123');

        // Update this press event to use getAllByText
        const createButtons = getAllByText('Create Account');
        fireEvent.press(createButtons[createButtons.length - 1]);

        // Wait for the UI to change to the "Confirm" step
        const confirmPrompt = await findByText('Enter the verification code sent to test@test.com');
        expect(confirmPrompt).toBeTruthy();

        // Fill out Verification
        const codeInput = getByPlaceholderText('Verification Code');
        fireEvent.changeText(codeInput, '123456');

        // The button text changes to 'Confirm' in step 2
        fireEvent.press(getByText('Confirm'));

        await waitFor(() => {
            expect(auth.verifyEmail).toHaveBeenCalledWith('test@test.com', '123456', 'password123', 'MAPLE123', 'Oscar');
            expect(Alert.alert).toHaveBeenCalledWith('Success', 'Account created! Please sign in.');
            expect(router.push).toHaveBeenCalledWith('/sign-in');
    });
  });
});