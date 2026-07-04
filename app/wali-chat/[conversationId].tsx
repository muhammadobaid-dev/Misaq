import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Alert,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedKeyboard,
  useAnimatedStyle,
} from 'react-native-reanimated';
import { useLocalSearchParams, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import {
  Message,
  getMessages,
  sendMessage,
  markAsRead,
  subscribeToMessages,
} from '@/lib/chat-service';

type ListItem =
  | { type: 'message'; message: Message }
  | { type: 'date-separator'; label: string; id: string };

function formatTime(dateStr: string): string {
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateLabel(dateStr: string): string {
  const date = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (isSameDay(date, today)) return 'Today';
  if (isSameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'long', day: 'numeric' });
}

function getDateKey(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function buildListItems(messages: Message[]): ListItem[] {
  const items: ListItem[] = [];
  let lastDateKey: string | null = null;

  for (const message of messages) {
    const dateKey = getDateKey(message.created_at);
    items.push({ type: 'message', message });

    if (dateKey !== lastDateKey) {
      items.push({
        type: 'date-separator',
        label: formatDateLabel(message.created_at),
        id: `sep-${dateKey}`,
      });
      lastDateKey = dateKey;
    }
  }

  return items;
}

export default function WaliChatScreen() {
  const { conversationId, otherName, otherRelation, channelType } = useLocalSearchParams<{
    conversationId: string;
    otherName: string;
    otherRelation: string;
    channelType?: string;
  }>();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [profanityCount, setProfanityCount] = useState(0);
  const flatListRef = useRef<FlatList>(null);

  // Keyboard avoidance via Reanimated's `useAnimatedKeyboard` — runs on the UI
  // thread in lockstep with the native keyboard animation (no easing mismatch,
  // no JS-thread frame drops). Same pattern as the main chat: subtract
  // `insets.bottom` on iOS to avoid double-counting the home-indicator inset
  // that SafeAreaView (`edges={['bottom']}`) already pads; use full keyboard
  // height on Android.
  const keyboard = useAnimatedKeyboard();
  const spacerStyle = useAnimatedStyle(() => {
    const offset =
      Platform.OS === 'ios'
        ? keyboard.height.value - insets.bottom
        : keyboard.height.value;
    return { height: Math.max(0, offset) };
  });

  // Load messages + subscribe
  useEffect(() => {
    if (!conversationId || !user?.id) return;

    let unsubscribe: (() => void) | undefined;

    async function init() {
      const fetched = await getMessages(conversationId);
      setMessages(fetched);
      await markAsRead(conversationId, user!.id);

      unsubscribe = subscribeToMessages(conversationId, (newMessage: Message) => {
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMessage.id)) return prev;
          // Race-safe: if this is our own message and matches a pending optimistic
          // temp, replace the temp in place (covers the rare case where realtime
          // arrives before sendMessage resolves locally).
          if (newMessage.sender_id === user!.id) {
            const tempIdx = prev.findIndex(
              (m) => m.id.startsWith('temp-') && m.content === newMessage.content,
            );
            if (tempIdx >= 0) {
              const next = prev.slice();
              next[tempIdx] = newMessage;
              return next;
            }
          }
          return [...prev, newMessage];
        });
        if (newMessage.sender_id !== user!.id) {
          markAsRead(conversationId, user!.id);
        }
      });
    }

    init();
    return () => { unsubscribe?.(); };
  }, [conversationId, user?.id]);

  // Send text — optimistic UI: the bubble appears in the next render frame, then
  // moderation + DB writes run in the background. On block/error, the temp is
  // snapped off and the same alerts as before fire. The moderation pipeline in
  // lib/chat-service.ts is unchanged.
  const handleSend = useCallback(() => {
    const text = inputText.trim();
    if (!text || !user?.id) return;

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const optimistic: Message = {
      id: tempId,
      conversation_id: conversationId,
      sender_id: user.id,
      content: text,
      message_type: 'text',
      audio_url: null,
      audio_duration_seconds: null,
      read: false,
      created_at: new Date().toISOString(),
    };

    // Show the bubble immediately + clear input.
    setMessages((prev) => [...prev, optimistic]);
    setInputText('');

    // Capture profanity count at send-time so the alert text is stable if the
    // user sends another message before this one's moderation resolves.
    const baseProfanityCount = profanityCount;

    sendMessage(conversationId, user.id, text)
      .then(({ message: sent, blocked, reason }) => {
        if (blocked) {
          // Snap-remove the optimistic bubble.
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
          if (reason === 'profanity') {
            const newCount = baseProfanityCount + 1;
            setProfanityCount(newCount);
            Alert.alert(
              'Message Not Sent',
              newCount >= 3
                ? 'Vulgar language is not permitted. Repeated violations may result in account suspension.'
                : 'Vulgar language is not permitted. This message was not delivered.'
            );
          } else if (reason === 'contact_info') {
            Alert.alert(
              'Contact Info Blocked',
              'Sharing contact information is not allowed. Messages are kept within the app.'
            );
          }
          return;
        }
        if (sent) {
          // Replace the temp with the server's authoritative message in place.
          setMessages((prev) => prev.map((m) => (m.id === tempId ? sent : m)));
        }
      })
      .catch((e) => {
        console.error('[handleSend] Background send failed:', e);
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        Alert.alert('Failed to send', 'Please try again.');
      });
  }, [inputText, conversationId, user?.id, profanityCount]);

  const reversedMessages = [...messages].reverse();
  const listItems = buildListItems(reversedMessages);

  const renderItem = useCallback(
    ({ item }: { item: ListItem }) => {
      if (item.type === 'date-separator') {
        return (
          <View style={styles.dateSeparatorContainer}>
            <ThemedText style={[styles.dateSeparatorText, { color: colors.icon }]}>
              {item.label}
            </ThemedText>
          </View>
        );
      }

      const { message } = item;
      const isOwn = message.sender_id === user?.id;

      return (
        <View style={[styles.messageRow, isOwn ? styles.messageRowOwn : styles.messageRowOther]}>
          <View
            style={[
              styles.bubble,
              isOwn
                ? [styles.bubbleOwn, { backgroundColor: colors.tint }]
                : [styles.bubbleOther, { backgroundColor: colors.cardBackground }],
            ]}
          >
            <ThemedText
              style={[
                styles.bubbleText,
                isOwn ? { color: colors.onAccent } : { color: colors.text },
              ]}
            >
              {message.content}
            </ThemedText>
            <ThemedText style={[styles.timestamp, { color: isOwn ? 'rgba(255,255,255,0.7)' : colors.icon }]}>
              {formatTime(message.created_at)}
            </ThemedText>
          </View>
        </View>
      );
    },
    [user?.id, colors]
  );

  const keyExtractor = useCallback((item: ListItem) => {
    if (item.type === 'date-separator') return item.id;
    return item.message.id;
  }, []);

  const canSend = inputText.trim().length > 0;

  return (
    <>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <View>
              <ThemedText style={styles.headerTitle} numberOfLines={1}>
                {otherName ?? 'Chat'}
              </ThemedText>
              <ThemedText style={[styles.headerSubtitle, { color: colors.icon }]}>
                {channelType === 'wali_wali' ? 'Guardian (other family)' : otherRelation}
              </ThemedText>
            </View>
          ),
        }}
      />

      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: colors.background }]}
        edges={Platform.OS === 'android' ? [] : ['bottom']}
      >
        <View style={styles.container}>
          <FlatList
            ref={flatListRef}
            data={listItems}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            inverted
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <ThemedText style={[styles.emptyText, { color: colors.icon }]}>
                  Start the conversation with Salam!
                </ThemedText>
              </View>
            }
          />

          {/* Input bar — text only, no mic, no video */}
          <View style={[styles.inputRow, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
            <TextInput
              style={[
                styles.textInput,
                {
                  backgroundColor: colors.cardBackground,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              value={inputText}
              onChangeText={setInputText}
              placeholder="Type a message..."
              placeholderTextColor={colors.icon}
              multiline
              maxLength={2000}
              returnKeyType="default"
            />
            <Pressable
              onPress={handleSend}
              disabled={!canSend}
              style={[
                styles.sendButton,
                { backgroundColor: canSend ? colors.tint : colors.border },
              ]}
            >
              <Ionicons name="send" size={18} color={colors.onAccent} />
            </Pressable>
          </View>

          <Animated.View style={spacerStyle} />
        </View>
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1 },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexGrow: 1,
    justifyContent: 'flex-end',
  },

  // Header
  headerTitle: { fontSize: 16, fontWeight: '600' },
  headerSubtitle: { fontSize: 12 },

  // Messages
  messageRow: { marginVertical: 3, flexDirection: 'row' },
  messageRowOwn: { justifyContent: 'flex-end' },
  messageRowOther: { justifyContent: 'flex-start' },
  bubble: { borderRadius: 16, padding: 12, maxWidth: '78%' },
  bubbleOwn: { borderBottomRightRadius: 4 },
  bubbleOther: { borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 15, lineHeight: 21 },
  timestamp: { fontSize: 11, marginTop: 4, alignSelf: 'flex-end' },

  // Date separator
  dateSeparatorContainer: { alignItems: 'center', marginVertical: 12 },
  dateSeparatorText: { fontSize: 12, fontWeight: '500' },

  // Empty
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 15, textAlign: 'center' },

  // Input
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  textInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 15,
    maxHeight: 120,
    lineHeight: 20,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
