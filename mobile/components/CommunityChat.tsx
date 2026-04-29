import React, { useEffect, useRef, useState } from 'react';
import {
  View, TextInput, FlatList, Text, TouchableOpacity,
  KeyboardAvoidingView, Platform, Modal, Pressable, StyleSheet,
} from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { io, Socket } from 'socket.io-client';
import { useRouter } from 'expo-router';
import { BASE_URL } from '@/constants/api';
import { getMe } from '@/frontend_fetch/auth';
import { getTimeAgo } from '@/utils/timeUtils';
import { ALLOWED_REACTIONS, ReactionEmoji } from '@/frontend_fetch/posts';
import { styles } from '../styles/_chat.styles';

type Message = {
  id: string;
  content: string;
  userId?: string;
  displayName?: string;
  createdAt: string;
  reactions?: Record<string, string[]>; // emoji → userIds[]
};

function getInitials(name: string): string {
  return name ? name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2) : '·';
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function CommunityChat() {
  const router = useRouter();
  const [messages, setMessages]       = useState<Message[]>([]);
  const [inputText, setInputText]     = useState('');
  const [socket, setSocket]           = useState<Socket | null>(null);
  const [currentUser, setCurrentUser] = useState<{ id: string; name: string } | null>(null);
  const [pickerTarget, setPickerTarget] = useState<string | null>(null); // messageId

  // Per-bubble double-tap tracking
  const lastTapRef = useRef<Record<string, number>>({});

  useEffect(() => {
    let newSocket: Socket;

    const setupChat = async () => {
      const token = await AsyncStorage.getItem('token');
      if (!token) return;

      let userId = '';
      try {
        const userProfile = await getMe(token);
        userId = userProfile.id;
        setCurrentUser({
          id: userId,
          name: userProfile.display_name || userProfile.email.split('@')[0],
        });
      } catch (e) {
        console.error('Failed to load user profile');
      }

      newSocket = io(BASE_URL, { auth: { token } });
      setSocket(newSocket);

      newSocket.on('chatHistory', (historicalMessages: Message[]) => {
        // reactions already included from server query — preserve them
        setMessages(historicalMessages.map(m => ({ ...m, reactions: m.reactions ?? {} })));
      });

      newSocket.on('receiveMessage', (message: Message) => {
        setMessages(prev => {
          // If this is our own message echoed back, replace the optimistic copy
          if (message.userId === userId) {
            const idx = prev.findIndex(
              m => !UUID_RE.test(m.id) && m.content === message.content && m.userId === message.userId
            );
            if (idx !== -1) {
              const next = [...prev];
              next[idx] = { ...message, reactions: prev[idx].reactions ?? {} };
              return next;
            }
          }
          // Otherwise prepend (other users' messages)
          return [{ ...message, reactions: {} }, ...prev];
        });
      });

      // Full reactions state for a message — replace entirely (server is source of truth)
      newSocket.on('messageReaction', ({ messageId, reactions }: { messageId: string; reactions: Record<string, string[]> }) => {
        setMessages(prev => prev.map(m =>
          m.id === messageId ? { ...m, reactions } : m
        ));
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
        createdAt: new Date().toISOString(),
        reactions: {},
      };
      setMessages(prev => [localMsg, ...prev]);
      socket.emit('sendMessage', localMsg);
      setInputText('');
    }
  };

  const handleDoubleTap = (messageId: string) => {
    const now = Date.now();
    const last = lastTapRef.current[messageId] ?? 0;
    if (now - last < 300) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setPickerTarget(messageId);
    }
    lastTapRef.current[messageId] = now;
  };

  const handleReaction = (emoji: ReactionEmoji) => {
    if (!pickerTarget || !socket || !currentUser) return;
    setPickerTarget(null);
    Haptics.selectionAsync();
    socket.emit('reactToMessage', { messageId: pickerTarget, emoji });
  };

  const renderMessage = ({ item, index }: { item: Message; index: number }) => {
    const isMe      = item.userId === currentUser?.id;
    const initials  = getInitials(item.displayName || 'Resident');

    const newerItem = index > 0 ? messages[index - 1] : null;
    const olderItem = index < messages.length - 1 ? messages[index + 1] : null;

    const isGroupedWithOlder = olderItem &&
      olderItem.userId === item.userId &&
      (new Date(item.createdAt).getTime() - new Date(olderItem.createdAt).getTime() < 60000);

    const isGroupedWithNewer = newerItem &&
      newerItem.userId === item.userId &&
      (new Date(newerItem.createdAt).getTime() - new Date(item.createdAt).getTime() < 60000);

    const handleProfilePress = () => {
      if (!isMe && item.userId) router.push(`/profile/${item.userId}`);
    };

    const reactionEntries = Object.entries(item.reactions ?? {}).filter(([, ids]) => ids.length > 0);

    return (
      <View style={[
        styles.messageContainer,
        isMe && styles.messageContainerMe,
        { marginBottom: isGroupedWithNewer ? 2 : 16 },
      ]}>

        {/* Avatar */}
        <TouchableOpacity
          style={[styles.avatar, isGroupedWithNewer && { backgroundColor: 'transparent' }]}
          onPress={handleProfilePress}
          disabled={isMe || !!isGroupedWithNewer}
          activeOpacity={0.6}
        >
          {!isGroupedWithNewer && <Text style={styles.avatarText}>{initials}</Text>}
        </TouchableOpacity>

        <View style={styles.messageContent}>

          {/* Bubble — double-tap to react */}
          <TouchableOpacity
            onPress={() => handleDoubleTap(item.id)}
            activeOpacity={0.85}
          >
            <View style={[
              styles.messageBubble,
              isMe && styles.messageBubbleMe,
              isGroupedWithOlder && (isMe ? { borderTopRightRadius: 4 } : { borderTopLeftRadius: 4 }),
              isGroupedWithNewer && (isMe ? { borderBottomRightRadius: 4 } : { borderBottomLeftRadius: 4 }),
            ]}>
              {!isMe && !isGroupedWithOlder && (
                <TouchableOpacity onPress={handleProfilePress} activeOpacity={0.6}>
                  <Text style={styles.senderNameInside}>{item.displayName}</Text>
                </TouchableOpacity>
              )}
              <Text style={styles.messageText}>{item.content}</Text>
            </View>
          </TouchableOpacity>

          {/* Reaction badges */}
          {reactionEntries.length > 0 && (
            <View style={[chatReactionStyles.row, isMe && chatReactionStyles.rowMe]}>
              {reactionEntries.map(([emoji, userIds]) => {
                const mine = currentUser ? userIds.includes(currentUser.id) : false;
                return (
                  <TouchableOpacity
                    key={emoji}
                    onPress={() => {
                      if (socket && currentUser) {
                        Haptics.selectionAsync();
                        socket.emit('reactToMessage', { messageId: item.id, emoji });
                      }
                    }}
                    style={[chatReactionStyles.badge, mine && chatReactionStyles.badgeActive]}
                    activeOpacity={0.7}
                  >
                    <Text style={chatReactionStyles.badgeEmoji}>{emoji}</Text>
                    <Text style={chatReactionStyles.badgeCount}>{userIds.length}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Timestamp */}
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
        testID="chat-flatlist"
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

      {/* Reaction picker modal */}
      <Modal
        visible={pickerTarget !== null}
        transparent
        animationType="none"
        onRequestClose={() => setPickerTarget(null)}
      >
        <Pressable style={chatReactionStyles.backdrop} onPress={() => setPickerTarget(null)}>
          <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(120)} style={chatReactionStyles.pickerBar}>
            {(() => {
              const targetMsg = messages.find(m => m.id === pickerTarget);
              const myEmoji = currentUser
                ? Object.entries(targetMsg?.reactions ?? {}).find(([, ids]) => ids.includes(currentUser.id))?.[0]
                : undefined;
              return ALLOWED_REACTIONS.map((emoji, i) => (
                <Animated.View key={emoji} entering={ZoomIn.delay(i * 25).duration(180)}>
                  <TouchableOpacity
                    onPress={() => handleReaction(emoji)}
                    style={[chatReactionStyles.pickerBtn, myEmoji === emoji && chatReactionStyles.pickerBtnActive]}
                    activeOpacity={0.6}
                  >
                    <Text style={chatReactionStyles.pickerEmoji}>{emoji}</Text>
                  </TouchableOpacity>
                </Animated.View>
              ));
            })()}
          </Animated.View>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const chatReactionStyles = StyleSheet.create({
  row:         { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  rowMe:       { justifyContent: 'flex-end' },
  badge:       { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 12, backgroundColor: '#F2F2F7', borderWidth: 1, borderColor: 'transparent' },
  badgeActive: { backgroundColor: '#E3F2FD', borderColor: '#1A1A1A' },
  badgeEmoji:  { fontSize: 13 },
  badgeCount:  { fontSize: 11, fontWeight: '600', color: '#1A1A1A' },

  backdrop:    { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' },
  pickerBar:   { flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 32, paddingHorizontal: 12, paddingVertical: 10, gap: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 8 },
  pickerBtn:       { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  pickerBtnActive: { backgroundColor: '#E3F2FD', borderWidth: 2, borderColor: '#1A1A1A' },
  pickerEmoji:     { fontSize: 28 },
});
