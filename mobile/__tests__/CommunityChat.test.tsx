import React from 'react';
import { render, fireEvent, waitFor, act } from '@testing-library/react-native';
import CommunityChat from '../components/CommunityChat';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as authFetch from '@/frontend_fetch/auth';

// ─── Mocks ───
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => Promise.resolve('mock_token')),
}));

jest.mock('@/frontend_fetch/auth', () => ({
  getMe: jest.fn(() => Promise.resolve({ id: 'user_1', display_name: 'Oscar G.', email: 'oscar@test.com' })),
}));

// Mock socket.io to intercept emits and simulate receives
const mockEmit = jest.fn();
const mockOn = jest.fn();
jest.mock('socket.io-client', () => ({
  io: jest.fn(() => ({
    emit: mockEmit,
    on: mockOn,
    disconnect: jest.fn(),
  })),
}));

describe('CommunityChat Frontend (TC-F1 to TC-F4)', () => {
  beforeEach(() => {
      jest.useFakeTimers();
    jest.clearAllMocks();
  });

  afterEach(() => {
      // Force any pending FlatList timers to complete inside an act() block before the test officially ends
      act(() => {
        jest.runAllTimers();
      });
      // Restore real timers for the next test cycle
      jest.useRealTimers();
    });

  test('TC-F1: Optimistic Rendering (No Network Delay)', async () => {
    const { getByPlaceholderText, getByText } = render(<CommunityChat />);

    // Wait for initial setup (getMe and socket connection) to complete
    // This handles the async state update inside CommunityChat's useEffect
    await waitFor(() => {
      expect(authFetch.getMe).toHaveBeenCalled();
      expect(mockOn).toHaveBeenCalledWith('receiveMessage', expect.any(Function));
    });

    // Type a message and send
    const input = getByPlaceholderText('Message your community...');
    fireEvent.changeText(input, 'Optimistic Test Message');

    const sendBtn = getByText('Send');
    fireEvent.press(sendBtn);

    // The message should instantly appear on screen
    expect(getByText('Optimistic Test Message')).toBeTruthy();

    // The input should be cleared
    expect(input.props.value).toBe('');

    // The socket should have been instructed to emit the message
    expect(mockEmit).toHaveBeenCalledWith('sendMessage', expect.objectContaining({
      content: 'Optimistic Test Message'
    }));
  });

  test('TC-F2: The Inverted List Rendering', async () => {
    // Adding waitFor here to handle initialization even if we aren't asserting on it yet
    const { getByTestId } = render(<CommunityChat />);

    await waitFor(() => {
        expect(authFetch.getMe).toHaveBeenCalled();
    });

    const flatList = getByTestId('chat-flatlist');
    expect(flatList.props.inverted).toBe(true);
  });

  test('TC-F3: Rapid-Fire Grouping (Same User, < 60 seconds)', async () => {
    const { getByText, queryAllByText } = render(<CommunityChat />);

    // Ensure component is ready
    await waitFor(() => {
      expect(mockOn).toHaveBeenCalledWith('receiveMessage', expect.any(Function));
    });

    // Simulate the server sending two messages from the same user instantly
    const receiveMessageCallback = mockOn.mock.calls.find(call => call[0] === 'receiveMessage')[1];

    const time1 = new Date().toISOString();
    const time2 = new Date(Date.now() + 5000).toISOString(); // 5 seconds later

    // Wrap state updates from the callback in waitFor to handle 'act'
    await waitFor(() => {
      receiveMessageCallback({ id: '1', content: 'Message 1', userId: 'user_2', displayName: 'Erik', createdAt: time1 });
    });

    await waitFor(() => {
      receiveMessageCallback({ id: '2', content: 'Message 2', userId: 'user_2', displayName: 'Erik', createdAt: time2 });
    });

    // Both messages should render
    expect(getByText('Message 1')).toBeTruthy();
    expect(getByText('Message 2')).toBeTruthy();

    // Because they are grouped, "Erik" should only render ONCE (on the top message)
    const nameRenders = queryAllByText('Erik');
    expect(nameRenders.length).toBe(1);
  });

  test('TC-F4: Time-Break Grouping (Same User, > 60 seconds)', async () => {
    const { queryAllByText } = render(<CommunityChat />);

    await waitFor(() => {
      expect(mockOn).toHaveBeenCalledWith('receiveMessage', expect.any(Function));
    });

    const receiveMessageCallback = mockOn.mock.calls.find(call => call[0] === 'receiveMessage')[1];

    const time1 = new Date().toISOString();
    const time2 = new Date(Date.now() + 120000).toISOString(); // 2 MINUTES later

    await waitFor(() => {
      receiveMessageCallback({ id: '1', content: 'Message 1', userId: 'user_2', displayName: 'Erik', createdAt: time1 });
    });

    await waitFor(() => {
      receiveMessageCallback({ id: '2', content: 'Message 2', userId: 'user_2', displayName: 'Erik', createdAt: time2 });
    });

    // Because they are over 60 seconds apart, the grouping breaks.
    // The name "Erik" should render TWICE (once for each distinct message block).
    const nameRenders = queryAllByText('Erik');
    expect(nameRenders.length).toBe(2);
  });
});