import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import { subscribeToMessages } from '@/lib/chat-service';
import {
  getMessagesWithTranscript,
  flagMessage,
  getFlaggedMessageIds,
  type MessageWithTranscript,
} from '@/lib/wali-dashboard-service';

type ListItem =
  | { type: 'message'; message: MessageWithTranscript }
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

function buildListItems(messages: MessageWithTranscript[]): ListItem[] {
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

export default function WaliReadOnlyChatScreen() {
  const { conversationId, wardName, matchName, wardId } = useLocalSearchParams<{
    conversationId: string;
    wardName: string;
    matchName: string;
    wardId: string;
  }>();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const { user } = useAuth();

  const [messages, setMessages] = useState<MessageWithTranscript[]>([]);
  const [flaggedIds, setFlaggedIds] = useState<Set<string>>(new Set());
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    if (!conversationId || !user?.id) return;

    let unsubscribe: (() => void) | undefined;

    async function init() {
      const [fetched, flagged] = await Promise.all([
        getMessagesWithTranscript(conversationId),
        getFlaggedMessageIds(conversationId, user!.id),
      ]);
      setMessages(fetched);
      setFlaggedIds(flagged);

      unsubscribe = subscribeToMessages(conversationId, (newMessage) => {
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMessage.id)) return prev;
          return [...prev, newMessage as MessageWithTranscript];
        });
      });
    }

    init();
    return () => { unsubscribe?.(); };
  }, [conversationId, user?.id]);

  const handleFlag = useCallback(
    (messageId: string) => {
      if (!user?.id || flaggedIds.has(messageId)) return;

      Alert.alert('Flag Message', 'Flag this message for review?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Flag',
          onPress: async () => {
            const success = await flagMessage(messageId, conversationId, user!.id);
            if (success) {
              setFlaggedIds((prev) => new Set(prev).add(messageId));
            }
          },
        },
      ]);
    },
    [user?.id, conversationId, flaggedIds]
  );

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
      const isWard = message.sender_id === wardId;
      const senderName = isWard ? wardName : matchName;
      const bubbleColor = isWard ? colors.tint : colors.cardBackground;
      const textColor = isWard ? colors.onAccent : colors.text;
      const isFlagged = flaggedIds.has(message.id);

      return (
        <View style={[styles.messageRow, isWard ? styles.messageRowLeft : styles.messageRowRight]}>
          <View style={{ maxWidth: '78%' }}>
            {/* Sender name */}
            <ThemedText style={[styles.senderName, { color: isWard ? colors.tint : colors.icon }]}>
              {senderName}
            </ThemedText>

            <View style={[styles.bubble, { backgroundColor: bubbleColor }]}>
              {/* Voice message display */}
              {message.message_type === 'voice' ? (
                <View>
                  <ThemedText style={[styles.voiceLabel, { color: textColor }]}>
                    {'\uD83C\uDFA4'} Voice message ({formatDuration(message.audio_duration_seconds ?? 0)})
                  </ThemedText>
                  {message.transcript && (
                    <ThemedText style={[styles.transcript, { color: isWard ? 'rgba(255,255,255,0.7)' : colors.icon }]}>
                      {message.transcript}
                    </ThemedText>
                  )}
                </View>
              ) : (
                <ThemedText style={[styles.bubbleText, { color: textColor }]}>
                  {message.content}
                </ThemedText>
              )}

              <View style={styles.messageFooter}>
                <ThemedText style={[styles.timestamp, { color: isWard ? 'rgba(255,255,255,0.7)' : colors.icon }]}>
                  {formatTime(message.created_at)}
                </ThemedText>
                <Pressable onPress={() => handleFlag(message.id)} hitSlop={8}>
                  <Ionicons
                    name={isFlagged ? 'flag' : 'flag-outline'}
                    size={14}
                    color={isFlagged ? colors.error : (isWard ? 'rgba(255,255,255,0.5)' : colors.icon)}
                  />
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      );
    },
    [colors, wardId, wardName, matchName, flaggedIds, handleFlag]
  );

  const keyExtractor = useCallback((item: ListItem) => {
    if (item.type === 'date-separator') return item.id;
    return item.message.id;
  }, []);

  return (
    <>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <View>
              <ThemedText style={styles.headerTitle} numberOfLines={1}>
                {wardName} & {matchName}
              </ThemedText>
              <ThemedText style={[styles.headerSubtitle, { color: colors.icon }]}>
                Read-only
              </ThemedText>
            </View>
          ),
        }}
      />

      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: colors.background }]}
        edges={['bottom']}
      >
        <FlatList
          ref={flatListRef}
          data={listItems}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          inverted
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <ThemedText style={[styles.emptyText, { color: colors.icon }]}>
                No messages yet.
              </ThemedText>
            </View>
          }
        />

        {/* Read-only footer */}
        <View style={[styles.readOnlyFooter, { borderTopColor: colors.border, backgroundColor: colors.cardBackground }]}>
          <Ionicons name="eye-outline" size={18} color={colors.icon} />
          <ThemedText style={[styles.readOnlyText, { color: colors.icon }]}>
            {"Read-only — Monitoring as "}{wardName}{"'s guardian"}
          </ThemedText>
        </View>
      </SafeAreaView>
    </>
  );
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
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
  messageRow: { marginVertical: 3 },
  messageRowLeft: { alignItems: 'flex-start' },
  messageRowRight: { alignItems: 'flex-end' },

  senderName: { fontSize: 12, fontWeight: '600', marginBottom: 2, marginLeft: 4 },

  bubble: { borderRadius: 16, padding: 12 },
  bubbleText: { fontSize: 15, lineHeight: 21 },

  voiceLabel: { fontSize: 14, fontWeight: '500' },
  transcript: { fontSize: 13, fontStyle: 'italic', marginTop: 4, lineHeight: 18 },

  messageFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    gap: 8,
  },
  timestamp: { fontSize: 11 },

  // Date separator
  dateSeparatorContainer: { alignItems: 'center', marginVertical: 12 },
  dateSeparatorText: { fontSize: 12, fontWeight: '500' },

  // Empty
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 15, textAlign: 'center' },

  // Footer
  readOnlyFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  readOnlyText: { fontSize: 13, fontWeight: '500' },
});
