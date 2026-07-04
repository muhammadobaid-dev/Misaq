import React, { useCallback, useState } from 'react';
import { FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { EmptyState } from '@/components/ui/empty-state';
import { ShimmerCircle, ShimmerLine } from '@/components/ui/shimmer';
import { ConversationRow } from '@/components/chats/conversation-row';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import {
  getConversations,
  getCachedConversations,
  setCachedConversations,
  ConversationWithDetails,
} from '@/lib/chat-service';
import { getBlockedUserIds } from '@/lib/report-service';

export default function ChatsScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { user, profile } = useAuth();

  const [conversations, setConversations] = useState<ConversationWithDetails[]>([]);
  const [loading, setLoading] = useState(true);

  const isFemaleWithoutWali =
    profile?.gender === 'female' && profile?.wali_status !== 'confirmed';

  // Refresh conversations on focus, but render the last-known list instantly
  // if we have it cached — the network refresh happens silently in the
  // background and any changes swap in over the cached rows.
  useFocusEffect(
    useCallback(() => {
      if (!user || isFemaleWithoutWali) return;
      let cancelled = false;

      // Cache-first: paint stale data immediately if we have any.
      const cached = getCachedConversations(user.id);
      if (cached) {
        setConversations(cached);
        setLoading(false);
      } else {
        setLoading(true); // first visit this bundle — shimmer is appropriate
      }

      // Always silently refresh in the background.
      async function load() {
        const [result, blockedIds] = await Promise.all([
          getConversations(user!.id),
          getBlockedUserIds(user!.id),
        ]);
        if (cancelled) return;
        const filtered = result.filter((c) => !blockedIds.has(c.otherUser.id));
        setConversations(filtered);
        setLoading(false);
        setCachedConversations(user!.id, filtered);
      }
      load();

      return () => { cancelled = true; };
    }, [user, isFemaleWithoutWali])
  );

  const handleOpenChat = useCallback((conv: ConversationWithDetails) => {
    router.push({
      pathname: '/chat/[conversationId]',
      params: {
        conversationId: conv.id,
        matchName: conv.otherUser.full_name ?? '',
        matchPhoto: conv.otherUser.photo_urls?.[0] ?? '',
        matchVerified: conv.otherUser.verification_status === 'verified' ? '1' : '0',
        isWali: conv.otherUser.isWali ? '1' : '0',
        waliRelationship: conv.otherUser.relationship ?? '',
        waliWardName: conv.otherUser.wardName ?? '',
        viewerIsWard: (conv.otherUser.wardUserId === user?.id) ? '1' : '0',
      },
    } as any);
  }, [router, user?.id]);

  const renderConversation = useCallback(
    ({ item, index }: { item: ConversationWithDetails; index: number }) => (
      <ConversationRow
        conversation={item}
        currentUserId={user?.id}
        index={index}
        onPress={() => handleOpenChat(item)}
      />
    ),
    [user?.id, handleOpenChat],
  );

  // ─── Wali gate for female users — UNCHANGED ───────────────────

  if (isFemaleWithoutWali) {
    const waliStatus = profile?.wali_status;

    const gateMessage =
      waliStatus === 'needs_support'
        ? 'Our team is working to help assign a guardian for you InshAllah. Chat will unlock once resolved.'
        : waliStatus === 'pending'
          ? 'Waiting for your wali to confirm. Chat will unlock once they accept.'
          : waliStatus === 'declined'
            ? 'Your wali declined the invitation. You can invite someone else.'
            : 'You need to invite your wali before you can chat.';

    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.container}>
          <ThemedText style={styles.header}>Chats</ThemedText>
          <ThemedView style={styles.centered}>
            <Ionicons name="shield-checkmark-outline" size={64} color={colors.tint} />
            <ThemedText type="subtitle" style={[styles.emptyTitle, { marginTop: 16 }]}>
              Wali Confirmation Required
            </ThemedText>
            <ThemedText style={[styles.emptySubtitle, { color: colors.icon }]}>
              {gateMessage}
            </ThemedText>

            {waliStatus === null && (
              <Pressable
                onPress={() => router.push('/wali-setup' as any)}
                style={[styles.waliCtaButton, { backgroundColor: colors.tint }]}
              >
                <ThemedText style={[styles.waliCtaText, { color: colors.onAccent }]}>Set Up Wali</ThemedText>
              </Pressable>
            )}

            {waliStatus === 'pending' && (
              <>
                <Pressable
                  onPress={() => router.push('/wali-setup' as any)}
                  style={[styles.waliCtaButton, { backgroundColor: colors.tint }]}
                >
                  <ThemedText style={[styles.waliCtaText, { color: colors.onAccent }]}>Resend Invite</ThemedText>
                </Pressable>
                <Pressable
                  onPress={() => router.push('/wali-setup' as any)}
                  style={[styles.waliOutlineButton, { borderColor: colors.tint }]}
                >
                  <ThemedText style={[styles.waliOutlineText, { color: colors.tint }]}>Check Status</ThemedText>
                </Pressable>
              </>
            )}

            {waliStatus === 'needs_support' && (
              <Pressable
                onPress={() => Linking.openURL('mailto:support@zafaf.app?subject=Wali%20Support%20Request')}
                style={[styles.waliCtaButton, { backgroundColor: colors.tint }]}
              >
                <ThemedText style={[styles.waliCtaText, { color: colors.onAccent }]}>Contact Support</ThemedText>
              </Pressable>
            )}

            {waliStatus === 'declined' && (
              <Pressable
                onPress={() => router.push('/wali-setup' as any)}
                style={[styles.waliCtaButton, { backgroundColor: colors.tint }]}
              >
                <ThemedText style={[styles.waliCtaText, { color: colors.onAccent }]}>Invite New Wali</ThemedText>
              </Pressable>
            )}
          </ThemedView>
        </ThemedView>
      </SafeAreaView>
    );
  }

  // ─── Normal chat list ──────────────────────────────────────────

  if (loading) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.container}>
          <ThemedText style={styles.header}>Chats</ThemedText>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <View key={i} style={[styles.skeletonRow, { borderBottomColor: colors.border }]}>
              <ShimmerCircle size={56} />
              <View style={styles.skeletonLines}>
                <ShimmerLine width="60%" height={14} />
                <ShimmerLine width="85%" height={12} />
              </View>
            </View>
          ))}
        </ThemedView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ThemedView style={styles.container}>
        <ThemedText style={styles.header}>Chats</ThemedText>

        {conversations.length === 0 ? (
          <EmptyState
            lottieSource={require('@/assets/animations/empty-chat.json')}
            title="No conversations yet"
            subtitle="When you and someone both express interest, you can chat here InshAllah"
          />
        ) : (
          <FlatList
            data={conversations}
            keyExtractor={(item) => item.id}
            renderItem={renderConversation}
            showsVerticalScrollIndicator={false}
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={10}
          />
        )}
      </ThemedView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  header: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 0.2,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
  },
  emptyTitle: {
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtitle: {
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 20,
  },
  // Skeleton row mirrors ConversationRow padding (16h / 12v) + 56 avatar +
  // 12 gap so the loading state matches the resolved layout exactly.
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  skeletonLines: {
    flex: 1,
    gap: 8,
  },
  waliCtaButton: {
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 32,
    alignItems: 'center',
    marginTop: 24,
  },
  waliCtaText: {
    fontSize: 16,
    fontWeight: '600',
  },
  waliOutlineButton: {
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 32,
    alignItems: 'center',
    marginTop: 12,
    borderWidth: 1,
  },
  waliOutlineText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
