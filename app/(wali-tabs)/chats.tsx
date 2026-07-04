import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { EmptyState } from '@/components/ui/empty-state';
import { ShimmerCircle, ShimmerLine } from '@/components/ui/shimmer';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import {
  getWaliInfo,
  getWardActiveMatch,
  getWaliChannels,
  getCachedWaliChats,
  setCachedWaliChats,
  type ActiveMatchData,
  type WaliChannelInfo,
  type WaliDashboardData,
} from '@/lib/wali-dashboard-service';

function formatLastMessageTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Now';
  if (diffMins < 60) return `${diffMins}m`;
  if (diffHours < 24) return `${diffHours}h`;
  if (diffDays < 7) return `${diffDays}d`;
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function WaliChatsScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { user } = useAuth();

  const [dashboardData, setDashboardData] = useState<WaliDashboardData | null>(null);
  const [activeMatch, setActiveMatch] = useState<ActiveMatchData | null>(null);
  const [channels, setChannels] = useState<WaliChannelInfo[]>([]);
  const [loading, setLoading] = useState(true);

  // Stale-while-revalidate: paint cached dashboard + active match + channels
  // instantly on focus, then refresh in the background. The previously-serial
  // waliInfo→activeMatch→channels chain is now parallelized — info and match
  // fetch concurrently, and channels kicks off as soon as match resolves.
  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      let cancelled = false;

      const cached = getCachedWaliChats(user.id);
      if (cached) {
        setDashboardData(cached.dashboardData);
        setActiveMatch(cached.activeMatch);
        setChannels(cached.channels);
        setLoading(false);
      } else {
        setLoading(true);
      }

      async function load() {
        const [info, match] = await Promise.all([
          getWaliInfo(user!.id),
          getWardActiveMatch(user!.id),
        ]);
        if (cancelled) return;
        setDashboardData(info);
        setActiveMatch(match);

        let freshChannels: WaliChannelInfo[] = [];
        if (match) {
          freshChannels = await getWaliChannels(user!.id, match.taarufConversation.id);
          if (cancelled) return;
          setChannels(freshChannels);
        } else {
          setChannels([]);
        }
        setLoading(false);
        if (info) {
          setCachedWaliChats(user!.id, {
            dashboardData: info,
            activeMatch: match,
            channels: freshChannels,
          });
        }
      }
      load();

      return () => { cancelled = true; };
    }, [user])
  );

  const handleOpenReadOnly = useCallback(() => {
    if (!activeMatch || !dashboardData) return;
    router.push({
      pathname: '/wali-chat/readonly/[conversationId]',
      params: {
        conversationId: activeMatch.taarufConversation.id,
        wardName: dashboardData.wardProfile.full_name ?? 'Ward',
        matchName: activeMatch.matchProfile.full_name ?? 'Match',
        wardId: dashboardData.wardProfile.id,
      },
    } as any);
  }, [activeMatch, dashboardData, router]);

  const handleOpenChannel = useCallback((channel: WaliChannelInfo) => {
    router.push({
      pathname: '/wali-chat/[conversationId]',
      params: {
        conversationId: channel.conversation.id,
        otherName: channel.otherParticipant.full_name ?? 'Contact',
        otherRelation: channel.relationLabel,
        channelType: channel.channelType,
      },
    } as any);
  }, [router]);

  if (loading) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.container}>
          <ThemedText type="title" style={styles.header}>Chats</ThemedText>
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={[styles.chatRow, { borderBottomColor: colors.border }]}>
              <ShimmerCircle size={48} />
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

  if (!activeMatch) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.container}>
          <ThemedText type="title" style={styles.header}>Chats</ThemedText>
          <EmptyState
            lottieSource={require('@/assets/animations/empty-chat.json')}
            title="No active conversations"
            subtitle="Conversations will appear when your ward is matched"
          />
        </ThemedView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ThemedView style={styles.container}>
        <ThemedText type="title" style={styles.header}>Chats</ThemedText>

        {/* Ta'aruf Conversation (Read-Only) */}
        <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>
          {"Ta'aruf Conversation"}
        </ThemedText>
        <Pressable
          onPress={handleOpenReadOnly}
          style={[styles.chatRow, { borderBottomColor: colors.border }]}
        >
          <View style={[styles.readOnlyIcon, { backgroundColor: colors.tint + '20' }]}>
            <Ionicons name="eye-outline" size={24} color={colors.tint} />
          </View>
          <View style={styles.chatInfo}>
            <View style={styles.chatTopRow}>
              <ThemedText type="defaultSemiBold" style={styles.chatName} numberOfLines={1}>
                {dashboardData?.wardProfile.full_name ?? 'Ward'} & {activeMatch.matchProfile.full_name ?? 'Match'}
              </ThemedText>
            </View>
            <View style={styles.chatBottomRow}>
              <View style={[styles.readOnlyBadge, { backgroundColor: colors.border }]}>
                <ThemedText style={[styles.readOnlyBadgeText, { color: colors.icon }]}>Read Only</ThemedText>
              </View>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.icon} />
        </Pressable>

        {/* My Conversations */}
        {channels.length > 0 && (
          <>
            <ThemedText type="defaultSemiBold" style={[styles.sectionTitle, { marginTop: 24 }]}>
              My Conversations
            </ThemedText>
            <FlatList
              data={channels}
              keyExtractor={(item) => item.conversation.id}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => handleOpenChannel(item)}
                  style={[styles.chatRow, { borderBottomColor: colors.border }]}
                >
                  {item.otherParticipant.photo_urls?.[0] ? (
                    <Image
                      source={{ uri: item.otherParticipant.photo_urls[0] }}
                      style={styles.avatar}
                      contentFit="cover"
                    />
                  ) : (
                    <View style={[styles.avatarPlaceholder, { backgroundColor: colors.tint }]}>
                      <ThemedText style={[styles.avatarInitial, { color: colors.onAccent }]}>
                        {(item.otherParticipant.full_name ?? '?')[0].toUpperCase()}
                      </ThemedText>
                    </View>
                  )}
                  <View style={styles.chatInfo}>
                    <View style={styles.chatTopRow}>
                      <ThemedText type="defaultSemiBold" style={styles.chatName} numberOfLines={1}>
                        {item.otherParticipant.full_name ?? 'Contact'}
                      </ThemedText>
                      {item.lastMessage && (
                        <ThemedText style={[styles.chatTime, { color: colors.icon }]}>
                          {formatLastMessageTime(item.lastMessage.created_at)}
                        </ThemedText>
                      )}
                    </View>
                    <View style={styles.chatBottomRow}>
                      <ThemedText style={[styles.chatRelation, { color: colors.tint }]}>
                        {item.relationLabel}
                      </ThemedText>
                      {item.lastMessage && (
                        <ThemedText
                          style={[styles.chatPreview, { color: item.unreadCount > 0 ? colors.text : colors.icon }]}
                          numberOfLines={1}
                        >
                          {item.lastMessage.sender_id === user?.id ? 'You: ' : ''}
                          {item.lastMessage.content}
                        </ThemedText>
                      )}
                    </View>
                  </View>
                  {item.unreadCount > 0 && (
                    <View style={[styles.badge, { backgroundColor: colors.tint }]}>
                      <ThemedText style={[styles.badgeText, { color: colors.onAccent }]}>
                        {item.unreadCount > 99 ? '99+' : item.unreadCount}
                      </ThemedText>
                    </View>
                  )}
                </Pressable>
              )}
              showsVerticalScrollIndicator={false}
            />
          </>
        )}
      </ThemedView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
  sectionTitle: { paddingHorizontal: 16, marginBottom: 8, fontSize: 15 },
  emptyTitle: { marginTop: 16, textAlign: 'center' },
  emptySubtitle: { marginTop: 8, textAlign: 'center', lineHeight: 20 },
  skeletonLines: { flex: 1, marginLeft: 12, gap: 8 },

  // Chat rows
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  readOnlyIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  avatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { fontSize: 18, fontWeight: '700' },
  chatInfo: { flex: 1, marginLeft: 12 },
  chatTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  chatName: { fontSize: 15, flex: 1, marginRight: 8 },
  chatTime: { fontSize: 12 },
  chatBottomRow: { gap: 2 },
  chatRelation: { fontSize: 12, fontWeight: '600' },
  chatPreview: { fontSize: 13 },
  readOnlyBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, alignSelf: 'flex-start' },
  readOnlyBadgeText: { fontSize: 11, fontWeight: '600' },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
});
