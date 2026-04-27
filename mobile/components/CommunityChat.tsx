import React, { useEffect, useState } from 'react';
import { View, TextInput, FlatList, Text, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io, Socket } from 'socket.io-client';
import { useRouter } from 'expo-router';
import { BASE_URL } from '@/constants/api';
import { getMe } from '@/frontend_fetch/auth';
import { getTimeAgo } from '@/utils/timeUtils';
import { styles } from '../styles/_chat.styles';

type Message = {
  id: string;
  content: string;
  userId?: string;
  displayName?: string;
  createdAt: string;
};

function getInitials(name: string): string {
  return name ? name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2) : '·';
}

export default function CommunityChat() {
  const router = useRouter(); // Initialize router for navigation
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [socket, setSocket] = useState<Socket | null>(null);
  const [currentUser, setCurrentUser] = useState<{ id: string, name: string } | null>(null);

  useEffect(() => {
    let newSocket: Socket;

    const setupChat = async () => {
      const token = await AsyncStorage.getItem('token');
      if (!token) return;

      try {
        const userProfile = await getMe(token);
        setCurrentUser({
          id: userProfile.id,
          name: userProfile.display_name || userProfile.email.split('@')[0]
        });
      } catch (e) {
        console.error("Failed to load user profile");
      }

      newSocket = io(BASE_URL, { auth: { token } });
      setSocket(newSocket);

      // Listen for the history payload from the server and set it as the initial state
      newSocket.on('chatHistory', (historicalMessages: Message[]) => {
        // Because the SQL query orders by DESC (newest first) and our FlatList
        // is inverted, we can just drop the array directly into state!
        setMessages(historicalMessages);
      });

      newSocket.on('receiveMessage', (message: Message) => {
        // PREPEND new messages so they appear at the bottom of the inverted list
        setMessages((prev) => [message, ...prev]);
      });
    };

    setupChat();

    return () => {
      if (newSocket) newSocket.disconnect();
    };
  }, []);

  const handleSend = () => {
    if (inputText.trim() && socket && currentUser) {
      const localMsg: Message = {
        id: Math.random().toString(),
        content: inputText.trim(),
        userId: currentUser.id,
        displayName: currentUser.name,
        createdAt: new Date().toISOString()
      };

      // PREPEND local message
      setMessages((prev) => [localMsg, ...prev]);

      socket.emit('sendMessage', localMsg);
      setInputText('');
    }
  };

  const renderMessage = ({ item, index }: { item: Message, index: number }) => {
    const isMe = item.userId === currentUser?.id;
    const initials = getInitials(item.displayName || 'Resident');

    // Because the list is INVERTED:
    // index 0 is the NEWEST message (bottom of screen)
    // index + 1 is the OLDER message (visually above)
    // index - 1 is the NEWER message (visually below)
    const newerItem = index > 0 ? messages[index - 1] : null;
    const olderItem = index < messages.length - 1 ? messages[index + 1] : null;

    // Group if sent by the same user within 60 seconds
    const isGroupedWithOlder = olderItem &&
      olderItem.userId === item.userId &&
      (new Date(item.createdAt).getTime() - new Date(olderItem.createdAt).getTime() < 60000);

    const isGroupedWithNewer = newerItem &&
      newerItem.userId === item.userId &&
      (new Date(newerItem.createdAt).getTime() - new Date(item.createdAt).getTime() < 60000);

    // Navigate to the profile screen
    const handleProfilePress = () => {
      if (!isMe && item.userId) {
        router.push(`/profile/${item.userId}`);
      }
    };

    return (
      <View style={[
        styles.messageContainer,
        isMe && styles.messageContainerMe,
        // If grouped with the message BELOW it, pull them tight together.
        // Otherwise, leave standard spacing between different blocks.
        { marginBottom: isGroupedWithNewer ? 2 : 16 }
      ]}>

        {/* Avatar: Wrap in TouchableOpacity */}
        <TouchableOpacity
          style={[styles.avatar, isGroupedWithNewer && { backgroundColor: 'transparent' }]}
          onPress={handleProfilePress}
          disabled={isMe || !!isGroupedWithNewer} // Disable if it's the current user or a transparent spacer
          activeOpacity={0.6}
        >
          {!isGroupedWithNewer && <Text style={styles.avatarText}>{initials}</Text>}
        </TouchableOpacity>

        <View style={styles.messageContent}>

          <View style={[
            styles.messageBubble,
            isMe && styles.messageBubbleMe,
            // Flatten top corners if grouped with older (above)
            isGroupedWithOlder && (isMe ? { borderTopRightRadius: 4 } : { borderTopLeftRadius: 4 }),
            // Flatten bottom corners if grouped with newer (below)
            isGroupedWithNewer && (isMe ? { borderBottomRightRadius: 4 } : { borderBottomLeftRadius: 4 })
          ]}>
            {/* Show name ONLY on the top-most message of the group */}
            {!isMe && !isGroupedWithOlder && (
              <TouchableOpacity onPress={handleProfilePress} activeOpacity={0.6}>
                <Text style={styles.senderNameInside}>{item.displayName}</Text>
              </TouchableOpacity>
            )}
            <Text style={styles.messageText}>{item.content}</Text>
          </View>

          {/* Show timestamp ONLY on the bottom-most message of the group */}
          {!isGroupedWithNewer && (
            <View style={[styles.messageFooter, isMe && styles.messageFooterMe]}>
              <Text style={styles.timestamp}>{getTimeAgo(item.createdAt)}</Text>
            </View>
          )}

        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <FlatList
        data={messages}
        inverted
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderMessage}
        contentContainerStyle={styles.chatList}
      />
      <View style={styles.inputContainer}>
        <TextInput
          value={inputText}
          onChangeText={setInputText}
          style={styles.input}
          placeholder="Message your community..."
          placeholderTextColor="#999"
        />
        <TouchableOpacity style={styles.sendButton} onPress={handleSend}>
          <Text style={styles.sendButtonText}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}