import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F5F5' },
  chatList: { padding: 16 },

  // Message Row Layout
  messageContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  messageContainerMe: {
    flexDirection: 'row-reverse',
  },

  // Avatar
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#1A1A1A',
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 8,
  },
  avatarText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },

  // Bubble & Content
  messageContent: { maxWidth: '75%' },
  messageBubble: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  messageBubbleMe: {
    backgroundColor: '#E6F9EE',
  },

  // Text inside the bubble
  senderNameInside: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1A9E50',
    marginBottom: 4,
    alignSelf: 'flex-start'
  },
  messageText: { fontSize: 16, color: '#1A1A1A' },

  // Footer (Timestamp)
  messageFooter: {
    flexDirection: 'row',
    marginTop: 4,
    marginHorizontal: 4,
  },
  messageFooterMe: {
    justifyContent: 'flex-end',
  },
  timestamp: { fontSize: 10, color: '#ADADAD' },

  // Input Area
  inputContainer: {
    flexDirection: 'row',
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E5EA',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 40,
    backgroundColor: '#F0F0F0',
    borderRadius: 20,
    paddingHorizontal: 16,
    fontSize: 16,
    color: '#1A1A1A',
  },
  sendButton: {
    backgroundColor: '#1A1A1A',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  sendButtonText: { color: '#FFFFFF', fontWeight: '600' },
});