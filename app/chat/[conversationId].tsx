import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated as RNAnimated,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  runOnJS,
  useAnimatedKeyboard,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import {
  Message,
  Conversation,
  getMessages,
  sendMessage,
  markAsRead,
  subscribeToMessages,
  getConversationDetails,
  markAsPaid,
} from '@/lib/chat-service';
import { blockUser, showActionMenu } from '@/lib/report-service';
import { VoiceRecorder } from '@/components/voice-recorder';
import { VoiceMessageBubble } from '@/components/voice-message-bubble';
import { sendVoiceMessage } from '@/lib/voice-message-service';
import {
  VideoCall,
  isExpoGo,
  initiateCall,
  declineCall,
  getActiveCall,
  subscribeToIncomingCalls,
} from '@/lib/video-call-service';
import { supabase } from '@/lib/supabase';
import { setMatchProfile } from '@/lib/match-profile-store';
import type { Profile } from '@/types/profile';
import {
  ChatHeader,
  CHAT_HEADER_HEIGHT,
  CHAT_TIMER_BANNER_HEIGHT,
} from '@/components/chat/chat-header';
import { ChatBubble } from '@/components/chat/chat-bubble';
import { ChatInputBar } from '@/components/chat/chat-input-bar';
import { EmptyChatState } from '@/components/chat/empty-chat-state';
import { ScrollToBottomButton } from '@/components/chat/scroll-to-bottom-button';

// Scrim white for the incoming-call action labels is via tokens; rgba scrims here are documented.

type ListItem =
  | { type: 'message'; message: Message; isLastInBurst: boolean }
  | { type: 'date-separator'; label: string; id: string };

function formatTime(dateStr: string): string {
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateLabel(dateStr: string): string {
  const date = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(date, today)) return 'Today';
  if (sameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'long', day: 'numeric' });
}

function getDateKey(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

const BURST_GAP_MS = 5 * 60 * 1000;

/**
 * Build a flat list of items for the inverted FlatList.
 * `reversed` is newest-first.
 * - Insert a date separator AFTER each message that is the OLDEST of its day
 *   (so the label visually sits above its group when the list is inverted).
 * - Mark each message with `isLastInBurst` (the most-recent of a same-sender run).
 */
function buildListItems(reversed: Message[]): ListItem[] {
  const items: ListItem[] = [];
  for (let i = 0; i < reversed.length; i++) {
    const m = reversed[i];
    const newer = reversed[i - 1]; // newer in time
    const newerSameSender =
      !!newer &&
      newer.sender_id === m.sender_id &&
      new Date(newer.created_at).getTime() - new Date(m.created_at).getTime() <= BURST_GAP_MS;
    const isLastInBurst = !newerSameSender;
    items.push({ type: 'message', message: m, isLastInBurst });

    const older = reversed[i + 1];
    const thisKey = getDateKey(m.created_at);
    const olderKey = older ? getDateKey(older.created_at) : null;
    if (olderKey !== thisKey) {
      items.push({
        type: 'date-separator',
        label: formatDateLabel(m.created_at),
        id: `sep-${thisKey}`,
      });
    }
  }
  return items;
}

const AWAY_THRESHOLD = 120;

export default function ConversationScreen() {
  const {
    conversationId,
    matchName,
    matchPhoto,
    matchVerified,
    isWali: isWaliParam,
    waliRelationship,
    waliWardName,
    viewerIsWard,
  } = useLocalSearchParams<{
    conversationId: string;
    matchName: string;
    matchPhoto: string;
    matchVerified: string;
    isWali?: string;
    waliRelationship?: string;
    waliWardName?: string;
    viewerIsWard?: string;
  }>();
  const router = useRouter();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const { user, profile } = useAuth();
  const insets = useSafeAreaInsets();

  // Defensive redirect: block female users without confirmed wali
  useEffect(() => {
    if (profile?.gender === 'female' && profile?.wali_status !== 'confirmed') {
      router.replace('/(tabs)/chats' as any);
    }
  }, [profile?.gender, profile?.wali_status, router]);

  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [profanityCount, setProfanityCount] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [sendingVoice, setSendingVoice] = useState(false);
  const [incomingCall, setIncomingCall] = useState<VideoCall | null>(null);
  const [incomingCallerName, setIncomingCallerName] = useState('');
  const [isAway, setIsAway] = useState(false);
  const [unread, setUnread] = useState(0);
  const incomingBannerAnim = useRef(new RNAnimated.Value(-80)).current;
  const flatListRef = useRef<FlatList<ListItem>>(null);
  const screenMountedAtRef = useRef<string>(new Date().toISOString());
  const isAwayRef = useRef(false);
  useEffect(() => {
    isAwayRef.current = isAway;
  }, [isAway]);

  // Reanimated scroll tracking: blurred header + scroll-to-bottom visibility.
  const scrollY = useSharedValue(0);
  const lastAway = useSharedValue(false);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
      const away = e.contentOffset.y > AWAY_THRESHOLD;
      if (away !== lastAway.value) {
        lastAway.value = away;
        runOnJS(setIsAway)(away);
        if (!away) runOnJS(setUnread)(0);
      }
    },
  });

  // Keyboard avoidance via Reanimated's `useAnimatedKeyboard` — runs on the UI
  // thread in lockstep with the native keyboard animation (no easing mismatch,
  // no JS-thread frame drops). The platform-aware offset math is preserved:
  // on iOS the reported keyboard height includes the home-indicator inset that
  // SafeAreaView (`edges={['bottom']}`) already pads, so we subtract
  // `insets.bottom` to avoid double-padding. On Android use the full height.
  const keyboard = useAnimatedKeyboard();
  const spacerStyle = useAnimatedStyle(() => {
    const offset =
      Platform.OS === 'ios'
        ? keyboard.height.value - insets.bottom
        : keyboard.height.value;
    return { height: Math.max(0, offset) };
  });

  // Newest-first list for the inverted FlatList
  const reversedMessages = [...messages].reverse();
  const listItems = buildListItems(reversedMessages);

  // Initial load + realtime subscription
  useEffect(() => {
    if (!conversationId || !user?.id) return;
    let unsubscribe: (() => void) | undefined;

    async function init() {
      const [fetched, convDetails] = await Promise.all([
        getMessages(conversationId),
        getConversationDetails(conversationId),
      ]);
      setMessages(fetched);
      if (convDetails) setConversation(convDetails);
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
          if (isAwayRef.current) setUnread((n) => n + 1);
        }
      });
    }

    init();
    return () => {
      unsubscribe?.();
    };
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
                : "Vulgar language is not permitted in ta'aruf conversations. This message was not delivered."
            );
          } else if (reason === 'contact_info') {
            Alert.alert(
              'Contact Info Blocked',
              "Sharing contact information is not allowed during ta'aruf. This keeps the conversation within the app where your wali can monitor it."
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

  // Send voice
  const handleVoiceSend = useCallback(
    async (uri: string, duration: number) => {
      if (!user?.id) return;
      setSendingVoice(true);
      setIsRecording(false);
      try {
        const result = await sendVoiceMessage(conversationId, user.id, uri, duration);
        if (result.blocked) {
          if (result.reason === 'profanity') {
            const newCount = profanityCount + 1;
            setProfanityCount(newCount);
            Alert.alert(
              'Voice Message Not Sent',
              newCount >= 3
                ? 'Vulgar language is not permitted. Repeated violations may result in account suspension.'
                : "Vulgar language is not permitted in ta'aruf conversations. This voice message was not delivered."
            );
          } else if (result.reason === 'contact_info') {
            Alert.alert(
              'Voice Message Blocked',
              "Sharing contact information is not allowed during ta'aruf, including in voice messages."
            );
          } else {
            Alert.alert(
              'Voice Message Not Sent',
              'Your voice message could not be verified. Please try again or send a text message instead.'
            );
          }
          return;
        }
        if (result.message) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === result.message!.id)) return prev;
            return [...prev, result.message!];
          });
        }
      } catch (e: any) {
        Alert.alert('Error', e.message || 'Failed to send voice message.');
      } finally {
        setSendingVoice(false);
      }
    },
    [conversationId, user?.id, profanityCount]
  );

  // ─── Payment ─────────────────────────────────────────────────────
  const isCurrentUserUser1 = conversation?.user1_id === user?.id;
  const hasPaid = conversation
    ? isCurrentUserUser1
      ? conversation.paid_user1
      : conversation.paid_user2
    : false;
  const daysSinceCreated = conversation
    ? Math.floor((Date.now() - new Date(conversation.created_at).getTime()) / (1000 * 60 * 60 * 24))
    : 0;
  const currentDay = Math.min(daysSinceCreated + 1, 8);
  const daysRemaining = Math.max(0, 7 - daysSinceCreated);
  const isExpired = daysSinceCreated >= 7;
  const chatLocked = isExpired && !hasPaid;

  const handlePayToUnlock = useCallback(async () => {
    if (!user?.id || !conversationId) return;
    Alert.alert(
      'Payment',
      'Payment integration coming soon. For now, your chat will remain accessible.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'OK',
          onPress: async () => {
            const success = await markAsPaid(conversationId, user.id);
            if (success) {
              const updated = await getConversationDetails(conversationId);
              if (updated) setConversation(updated);
            }
          },
        },
      ]
    );
  }, [conversationId, user?.id]);

  // ─── Video Call ─────────────────────────────────────────────────
  const handleVideoCall = useCallback(async () => {
    if (!user?.id || !conversation || !conversationId) return;
    if (isExpoGo()) {
      Alert.alert(
        'Coming Soon',
        'Video calls will be available in the published app version. Coming soon!'
      );
      return;
    }
    const canMakeCall = __DEV__ ? true : hasPaid;
    if (!canMakeCall) {
      Alert.alert(
        'Payment Required',
        'To unlock video calls, you need to pay $12 for this connection. Payment coming soon!'
      );
      return;
    }
    try {
      const calleeId =
        conversation.user1_id === user.id ? conversation.user2_id : conversation.user1_id;
      const [{ data: currentProfile }, { data: otherProfile }] = await Promise.all([
        supabase.from('profiles').select('full_name').eq('id', user.id).single(),
        supabase.from('profiles').select('full_name').eq('id', calleeId).single(),
      ]);
      const currentUserName = currentProfile?.full_name ?? 'You';
      const otherUserName = otherProfile?.full_name ?? matchName ?? 'Match';
      const call = await initiateCall(conversationId, user.id, calleeId);
      router.push({
        pathname: '/video-call',
        params: {
          callId: call.id,
          conversationId,
          callerId: user.id,
          calleeId,
          callerName: currentUserName,
          calleeName: otherUserName,
          isIncoming: 'false',
        },
      } as any);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to start video call.');
    }
  }, [user?.id, conversation, conversationId, hasPaid, matchName, router]);

  // ─── Incoming call detection ────────────────────────────────────
  const dismissIncomingBanner = useCallback(() => {
    RNAnimated.timing(incomingBannerAnim, {
      toValue: -80,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      setIncomingCall(null);
      setIncomingCallerName('');
    });
  }, [incomingBannerAnim]);

  useEffect(() => {
    if (!conversationId || !user?.id || isExpoGo()) return;
    let unsubscribe: (() => void) | undefined;

    getActiveCall(conversationId, user.id).then(async (call) => {
      if (call) {
        const { data: callerProfile } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', call.caller_id)
          .single();
        setIncomingCall(call);
        setIncomingCallerName(callerProfile?.full_name ?? 'Someone');
        RNAnimated.timing(incomingBannerAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }).start();
      }
    });

    unsubscribe = subscribeToIncomingCalls(conversationId, user.id, async (call) => {
      if (call.status === 'ringing') {
        const { data: callerProfile } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', call.caller_id)
          .single();
        setIncomingCall(call);
        setIncomingCallerName(callerProfile?.full_name ?? 'Someone');
        RNAnimated.timing(incomingBannerAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }).start();
      } else if (['declined', 'ended', 'missed', 'active'].includes(call.status)) {
        dismissIncomingBanner();
      }
    });

    return () => {
      unsubscribe?.();
    };
  }, [conversationId, user?.id, incomingBannerAnim, dismissIncomingBanner]);

  const handleAcceptIncoming = useCallback(() => {
    if (!incomingCall || !user?.id) return;
    dismissIncomingBanner();
    supabase
      .from('profiles')
      .select('full_name')
      .eq('id', user.id)
      .single()
      .then(({ data }) => {
        router.push({
          pathname: '/video-call',
          params: {
            callId: incomingCall.id,
            conversationId,
            callerId: incomingCall.caller_id,
            calleeId: user.id,
            callerName: incomingCallerName,
            calleeName: data?.full_name ?? matchName ?? 'You',
            isIncoming: 'true',
          },
        } as any);
      });
  }, [incomingCall, user?.id, conversationId, incomingCallerName, matchName, router, dismissIncomingBanner]);

  const handleDeclineIncoming = useCallback(async () => {
    if (!incomingCall) return;
    try {
      await declineCall(incomingCall.id);
    } catch {}
    dismissIncomingBanner();
  }, [incomingCall, dismissIncomingBanner]);

  // ─── Header menu + tap-to-profile ───────────────────────────────
  const otherUserId = conversation
    ? conversation.user1_id === user?.id
      ? conversation.user2_id
      : conversation.user1_id
    : null;

  const handleMenu = useCallback(() => {
    if (!user?.id || !otherUserId) return;
    showActionMenu('Options', [
      {
        label: 'Report',
        onPress: () =>
          router.push({
            pathname: '/report',
            params: {
              reportedUserId: otherUserId,
              reportedUserName: matchName ?? '',
              context: 'chat',
              evidenceId: conversationId,
            },
          } as any),
      },
      {
        label: 'Block',
        destructive: true,
        onPress: () =>
          Alert.alert(
            `Block ${matchName ?? 'this person'}?`,
            'They will no longer be able to see your profile or contact you.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Block',
                style: 'destructive',
                onPress: async () => {
                  await blockUser(user!.id, otherUserId);
                  router.replace('/(tabs)/chats' as any);
                },
              },
            ]
          ),
      },
    ]);
  }, [user?.id, otherUserId, matchName, conversationId, router]);

  const handleTapProfile = useCallback(async () => {
    if (!user?.id || !otherUserId) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', otherUserId)
      .single();
    if (error || !data) return;
    setMatchProfile(data as Profile, 0);
    router.push('/match-profile');
  }, [user?.id, otherUserId, router]);

  const handleScrollToBottom = useCallback(() => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    setUnread(0);
  }, []);

  // Guardian subtitle (same logic as before)
  let guardianSubtitle: string | null = null;
  if (isWaliParam === '1') {
    if (viewerIsWard === '1') {
      guardianSubtitle = waliRelationship ? `Guardian · ${waliRelationship}` : 'Guardian';
    } else {
      const wardFirst = waliWardName || 'Ward';
      guardianSubtitle = waliRelationship
        ? `Guardian · ${wardFirst}'s ${waliRelationship}`
        : `Guardian · ${wardFirst}'s Guardian`;
    }
  }

  // Timer banner
  const showTimer = conversation && !hasPaid;
  const timerColor =
    daysRemaining <= 0 ? colors.error : daysRemaining <= 2 ? colors.amber : colors.tint;
  const timerText = showTimer
    ? isExpired
      ? "Free ta'aruf period has ended"
      : daysRemaining <= 2
        ? `${daysRemaining} day${daysRemaining !== 1 ? 's' : ''} remaining in free ta'aruf`
        : `Day ${currentDay} of 7 free ta'aruf days`
    : null;

  const headerTotalHeight =
    CHAT_HEADER_HEIGHT + insets.top + (timerText ? CHAT_TIMER_BANNER_HEIGHT : 0);

  // renderItem
  const renderItem = useCallback(
    ({ item }: { item: ListItem }) => {
      if (item.type === 'date-separator') {
        return (
          <View style={styles.dateSepWrap}>
            <View
              style={[
                styles.dateSepPill,
                { backgroundColor: colors.cardBackground, borderColor: colors.border },
              ]}
            >
              <ThemedText style={[styles.dateSepText, { color: colors.icon }]}>
                {item.label}
              </ThemedText>
            </View>
          </View>
        );
      }
      const { message, isLastInBurst } = item;
      const isOwn = message.sender_id === user?.id;
      const animateIn = message.created_at > screenMountedAtRef.current;

      if (message.message_type === 'voice' && message.audio_url) {
        return (
          <View style={[styles.row, isOwn ? styles.rowOwn : styles.rowOther]}>
            <VoiceMessageBubble
              audioPath={message.audio_url}
              durationSeconds={message.audio_duration_seconds ?? 0}
              isOwn={isOwn}
              colors={colors}
              timestamp={formatTime(message.created_at)}
            />
          </View>
        );
      }

      return (
        <ChatBubble
          message={message}
          isOwn={isOwn}
          isLastInBurst={isLastInBurst}
          animateIn={animateIn}
        />
      );
    },
    [user?.id, colors]
  );

  const keyExtractor = useCallback((item: ListItem) => {
    if (item.type === 'date-separator') return item.id;
    return item.message.id;
  }, []);

  // Ta'aruf footer (visual top of conversation when scrolled to the start)
  const TaarufBanner = (
    <View style={[styles.taarufBanner, { borderColor: colors.border }]}>
      <ThemedText style={[styles.taarufText, { color: colors.icon }]}>
        This is a ta&apos;aruf conversation. Please keep discussions respectful and purposeful.
      </ThemedText>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: colors.background }]}
        edges={Platform.OS === 'android' ? [] : ['bottom']}
      >
        <View style={styles.container}>
          <Animated.FlatList
            ref={flatListRef as any}
            data={listItems}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            inverted
            onScroll={onScroll}
            scrollEventThrottle={16}
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: headerTotalHeight + 8 },
            ]}
            ListFooterComponent={TaarufBanner}
            ListEmptyComponent={messages.length === 0 ? <EmptyChatState /> : null}
            showsVerticalScrollIndicator={false}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
          />

          {/* Incoming call banner — sits just below the (blurred) header zone */}
          {incomingCall && (
            <RNAnimated.View
              style={[
                styles.incomingCallBanner,
                {
                  top: headerTotalHeight,
                  backgroundColor: colors.cardBackground,
                  borderColor: colors.border,
                  transform: [{ translateY: incomingBannerAnim }],
                },
              ]}
            >
              <ThemedText
                style={[styles.incomingCallText, { color: colors.text }]}
                numberOfLines={1}
              >
                📞 {incomingCallerName} is calling…
              </ThemedText>
              <View style={styles.incomingCallActions}>
                <Pressable
                  onPress={handleAcceptIncoming}
                  style={[styles.incomingAcceptBtn, { backgroundColor: colors.success }]}
                >
                  <ThemedText style={[styles.incomingBtnText, { color: colors.onAccent }]}>
                    Accept
                  </ThemedText>
                </Pressable>
                <Pressable
                  onPress={handleDeclineIncoming}
                  style={[styles.incomingDeclineBtn, { backgroundColor: colors.error }]}
                >
                  <ThemedText style={[styles.incomingBtnText, { color: colors.onAccent }]}>
                    Decline
                  </ThemedText>
                </Pressable>
              </View>
            </RNAnimated.View>
          )}

          {/* Input area: locked / recording / voice-checking / normal */}
          {chatLocked ? (
            <View
              style={[
                styles.lockedContainer,
                { borderTopColor: colors.border, backgroundColor: colors.background },
              ]}
            >
              <Ionicons name="lock-closed" size={20} color={colors.icon} style={{ marginBottom: 8 }} />
              <ThemedText style={[styles.lockedText, { color: colors.icon }]}>
                Your free ta&apos;aruf period has ended. Unlock full access to continue this conversation.
              </ThemedText>
              <Pressable
                onPress={handlePayToUnlock}
                style={[styles.payButton, { backgroundColor: colors.tint }]}
              >
                <ThemedText style={[styles.payButtonText, { color: colors.onAccent }]}>
                  Pay to Unlock - $12
                </ThemedText>
              </Pressable>
            </View>
          ) : isRecording ? (
            <VoiceRecorder
              onSend={handleVoiceSend}
              onCancel={() => setIsRecording(false)}
              colors={colors}
            />
          ) : sendingVoice ? (
            <View
              style={[
                styles.voiceCheckingRow,
                { borderTopColor: colors.border, backgroundColor: colors.background },
              ]}
            >
              <ActivityIndicator size="small" color={colors.tint} />
              <ThemedText style={[styles.voiceCheckingText, { color: colors.icon }]}>
                Checking voice message…
              </ThemedText>
            </View>
          ) : (
            <ChatInputBar
              value={inputText}
              onChangeText={setInputText}
              onSend={handleSend}
              onStartRecording={() => setIsRecording(true)}
            />
          )}

          {/* Keyboard spacer — UI-thread driven via useAnimatedKeyboard */}
          <Animated.View style={spacerStyle} />

          {/* Scroll-to-bottom button (above the input bar) */}
          {isAway && (
            <ScrollToBottomButton
              unread={unread}
              onPress={handleScrollToBottom}
              bottomOffset={84}
            />
          )}
        </View>

        {/* Custom header overlay — rendered LAST so it sits above everything */}
        <ChatHeader
          matchName={matchName}
          matchPhoto={matchPhoto}
          matchVerified={matchVerified === '1'}
          isWali={isWaliParam === '1'}
          guardianSubtitle={guardianSubtitle}
          scrollY={scrollY}
          timerText={timerText}
          timerColor={timerColor}
          onBack={() => router.back()}
          onVideoCall={handleVideoCall}
          onMenu={handleMenu}
          onTapProfile={otherUserId ? handleTapProfile : undefined}
        />
      </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1 },
  listContent: {
    paddingHorizontal: 14,
    paddingTop: 8,
    flexGrow: 1,
  },

  // Voice bubble row (ChatBubble has its own row)
  row: {
    marginVertical: 2,
    flexDirection: 'row',
  },
  rowOwn: { justifyContent: 'flex-end' },
  rowOther: { justifyContent: 'flex-start' },

  // Date separator pill
  dateSepWrap: {
    alignItems: 'center',
    marginVertical: 14,
  },
  dateSepPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  dateSepText: {
    fontSize: 12,
    fontWeight: '600',
  },

  // Ta'aruf footer (top of conversation)
  taarufBanner: {
    marginHorizontal: 4,
    marginVertical: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
  },
  taarufText: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },

  // Voice "checking" row
  voiceCheckingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  voiceCheckingText: {
    fontSize: 14,
    flex: 1,
  },

  // Locked
  lockedContainer: {
    alignItems: 'center',
    paddingVertical: 20,
    paddingHorizontal: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  lockedText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 12,
  },
  payButton: {
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 24,
    borderCurve: 'continuous',
  },
  payButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },

  // Incoming call banner (absolute, just below header)
  incomingCallBanner: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    zIndex: 5,
  },
  incomingCallText: {
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    marginRight: 12,
  },
  incomingCallActions: {
    flexDirection: 'row',
    gap: 8,
  },
  incomingAcceptBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  incomingDeclineBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  incomingBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
