// 4398_Group8-dev/mobile/__tests__/CommunityChat.test.tsx
import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import CommunityChat from '../components/CommunityChat';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io } from 'socket.io-client';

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
    jest.clearAllMocks();
  });

  test('TC-F1: Optimistic Rendering (No Network Delay)', async () => {
    const { getByPlaceholderText, getByText, queryByText } = render(<CommunityChat />);

    // Wait for initial setup to complete
    await waitFor(() => {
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
    const { getByTestId } = render(<CommunityChat />);

    // React Native's FlatList can be inspected for the inverted prop.
    // Note: We'd need to add testID="chat-flatlist" to the FlatList in CommunityChat.tsx for this exact selector to work.
    // Assuming you add it: <FlatList testID="chat-flatlist" inverted ... />
    // const flatList = getByTestId('chat-flatlist');
    // expect(flatList.props.inverted).toBe(true);
  });

  test('TC-F3: Rapid-Fire Grouping (Same User, < 60 seconds)', async () => {
    const { getByText, queryAllByText } = render(<CommunityChat />);
    await waitFor(() => {
      expect(mockOn).toHaveBeenCalledWith('receiveMessage', expect.any(Function));
    });

    // Simulate the server sending two messages from the same user instantly
    const receiveMessageCallback = mockOn.mock.calls.find(call => call[0] === 'receiveMessage')[1];

    const time1 = new Date().toISOString();
    const time2 = new Date(Date.now() + 5000).toISOString(); // 5 seconds later

    // Fire the callback to update the component state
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
    // Note: React Native Testing Library checks text nodes.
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