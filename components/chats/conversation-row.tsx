import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { formatRelativeTime } from '@/lib/format-relative-time';
import type { ConversationWithDetails } from '@/lib/chat-service';

type ConversationRowProps = {
  conversation: ConversationWithDetails;
  currentUserId: string | undefined;
  /** Used to stagger the FadeInDown entrance. Capped at 7 internally. */
  index: number;
  onPress: () => void;
};

const AVATAR_SIZE = 56;
const STAGGER_CAP = 7;

export function ConversationRow({
  conversation,
  currentUserId,
  index,
  onPress,
}: ConversationRowProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const { otherUser, lastMessage, unreadCount, hasWaliSupervision } = conversation;
  const isWaliConv = !!otherUser.isWali;
  const isVerified = otherUser.verification_status === 'verified';
  const photo = otherUser.photo_urls?.[0];
  const displayName = isWaliConv
    ? otherUser.full_name ?? 'Guardian'
    : otherUser.full_name ?? 'Unknown';
  const initial = displayName[0]?.toUpperCase() ?? '?';
  const isOwnLastMessage = lastMessage?.sender_id === currentUserId;
  const isVoice = lastMessage?.message_type === 'voice';
  const isUnread = unreadCount > 0;

  // Preview text — voice gets the mic-icon treatment in render, no leading text.
  const previewText: string = lastMessage
    ? isVoice
      ? isOwnLastMessage
        ? 'You: Voice message'
        : 'Voice message'
      : isOwnLastMessage
        ? `You: ${lastMessage.content}`
        : lastMessage.content
    : 'Start your taaruf, say salam';

  // Context-aware guardian subtitle (existing behaviour preserved verbatim)
  let guardianSubtitle: string | null = null;
  if (isWaliConv) {
    const currentUserIsTheWard = otherUser.wardUserId === currentUserId;
    if (currentUserIsTheWard) {
      guardianSubtitle = otherUser.relationship
        ? `Guardian · ${otherUser.relationship}`
        : 'Guardian';
    } else {
      const wardFirstName = otherUser.wardName ?? 'Ward';
      guardianSubtitle = otherUser.relationship
        ? `Guardian · ${wardFirstName}'s ${otherUser.relationship}`
        : `Guardian · ${wardFirstName}'s Guardian`;
    }
  }

  const previewColor = isUnread ? colors.text : colors.icon;

  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, STAGGER_CAP) * 50)
        .springify()
        .damping(18)
        .stiffness(170)}
    >
      <PressableScale
        onPress={onPress}
        hapticStyle="light"
        scaleTo={0.98}
        style={[styles.row, { borderBottomColor: colors.border }]}
      >
        {/* Avatar */}
        {photo ? (
          <Image
            source={{ uri: photo }}
            style={[
              styles.avatar,
              isVerified && { borderWidth: 2, borderColor: colors.verified },
            ]}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={200}
          />
        ) : (
          <View
            style={[
              styles.avatar,
              styles.avatarFallback,
              isVerified && { borderWidth: 2, borderColor: colors.verified },
            ]}
          >
            <LinearGradient
              colors={[colors.tint + '33', colors.tint + '0D']}
              style={StyleSheet.absoluteFill}
            />
            <ThemedText style={[styles.avatarInitial, { color: colors.tint }]}>
              {initial}
            </ThemedText>
          </View>
        )}

        {/* Right side: 2 (or 3 with guardian subtitle) stacked text rows */}
        <View style={styles.info}>
          <View style={styles.topRow}>
            <View style={styles.nameRow}>
              <ThemedText
                style={[styles.name, { color: colors.text }]}
                numberOfLines={1}
              >
                {displayName}
              </ThemedText>
              {hasWaliSupervision && (
                <Ionicons
                  name="shield-checkmark"
                  size={12}
                  color={colors.verified}
                  style={styles.shieldIcon}
                />
              )}
            </View>
            {lastMessage && (
              <ThemedText style={[styles.time, { color: colors.icon }]}>
                {formatRelativeTime(lastMessage.created_at)}
              </ThemedText>
            )}
          </View>

          {guardianSubtitle && (
            <View style={styles.guardianRow}>
              <Ionicons name="shield-checkmark" size={12} color={colors.verified} />
              <ThemedText style={[styles.guardianText, { color: colors.icon }]}>
                {guardianSubtitle}
              </ThemedText>
            </View>
          )}

          <View style={styles.bottomRow}>
            <View style={styles.previewWrap}>
              {isVoice && lastMessage && (
                <Ionicons
                  name="mic"
                  size={12}
                  color={previewColor}
                  style={styles.voiceIcon}
                />
              )}
              <ThemedText
                style={[
                  styles.preview,
                  { color: previewColor },
                  isUnread && styles.previewUnread,
                  !lastMessage && styles.previewEmpty,
                ]}
                numberOfLines={1}
              >
                {previewText}
              </ThemedText>
            </View>
            {isUnread && (
              <View style={[styles.badge, { backgroundColor: colors.tint }]}>
                <ThemedText style={[styles.badgeText, { color: colors.onAccent }]}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </ThemedText>
              </View>
            )}
          </View>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
  },
  avatarFallback: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 22,
    fontWeight: '700',
  },
  info: {
    flex: 1,
    minWidth: 0,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
    gap: 8,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    flexShrink: 1,
  },
  shieldIcon: {
    marginLeft: 6,
  },
  time: {
    fontSize: 12,
  },
  guardianRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    marginBottom: 2,
  },
  guardianText: {
    fontSize: 12,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  previewWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
    minWidth: 0,
  },
  voiceIcon: {
    marginRight: 0,
  },
  preview: {
    fontSize: 14,
    flexShrink: 1,
  },
  previewUnread: {
    fontWeight: '600',
  },
  previewEmpty: {
    fontStyle: 'italic',
  },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
