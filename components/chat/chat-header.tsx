import React from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { VerifiedBadge } from '@/components/verified-badge';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export const CHAT_HEADER_HEIGHT = 54;
export const CHAT_TIMER_BANNER_HEIGHT = 30;

type ChatHeaderProps = {
  matchName?: string;
  matchPhoto?: string;
  matchVerified: boolean;
  isWali: boolean;
  guardianSubtitle: string | null;
  scrollY: SharedValue<number>;
  /** Optional timer banner shown as a sub-row inside the (blurred) header. */
  timerText?: string | null;
  timerColor?: string;
  onBack: () => void;
  onVideoCall: () => void;
  onMenu: () => void;
  onTapProfile?: () => void;
};

export function ChatHeader({
  matchName,
  matchPhoto,
  matchVerified,
  isWali,
  guardianSubtitle,
  scrollY,
  timerText,
  timerColor,
  onBack,
  onVideoCall,
  onMenu,
  onTapProfile,
}: ChatHeaderProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const insets = useSafeAreaInsets();

  // Two stacked layers: solid bg fades out, blur fades in as content scrolls under.
  const solidStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 40], [1, 0], Extrapolation.CLAMP),
  }));
  const blurStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 40], [0, 1], Extrapolation.CLAMP),
  }));
  const borderStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 40], [0, 1], Extrapolation.CLAMP),
  }));

  const totalHeight =
    CHAT_HEADER_HEIGHT + insets.top + (timerText ? CHAT_TIMER_BANNER_HEIGHT : 0);

  return (
    <View
      style={[
        styles.root,
        { height: totalHeight, paddingTop: insets.top },
      ]}
      pointerEvents="box-none"
    >
      {/* Backgrounds */}
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }, solidStyle]}
        pointerEvents="none"
      />
      {Platform.OS !== 'web' && (
        <Animated.View style={[StyleSheet.absoluteFill, blurStyle]} pointerEvents="none">
          <BlurView
            intensity={colorScheme === 'dark' ? 60 : 35}
            tint={colorScheme}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      )}
      <Animated.View
        style={[styles.border, { backgroundColor: colors.border }, borderStyle]}
        pointerEvents="none"
      />

      {/* Content */}
      <View style={styles.row}>
        <Pressable onPress={onBack} hitSlop={10} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={26} color={colors.tint} />
        </Pressable>

        <Pressable
          onPress={onTapProfile}
          disabled={!onTapProfile}
          style={styles.titleArea}
        >
          {matchPhoto ? (
            <View
              style={[
                styles.avatarRing,
                matchVerified && { borderColor: colors.verified, borderWidth: 2 },
              ]}
            >
              <Image
                source={{ uri: matchPhoto }}
                style={styles.avatar}
                contentFit="cover"
                transition={200}
                cachePolicy="memory-disk"
              />
            </View>
          ) : (
            <View style={[styles.avatarPlaceholder, { backgroundColor: colors.tint }]}>
              <ThemedText style={[styles.avatarInitial, { color: colors.onAccent }]}>
                {matchName ? matchName[0].toUpperCase() : '?'}
              </ThemedText>
            </View>
          )}

          <View style={styles.titleText}>
            <View style={styles.nameRow}>
              <ThemedText style={styles.name} numberOfLines={1}>
                {matchName ?? 'Chat'}
              </ThemedText>
              {!isWali && matchVerified && !guardianSubtitle && (
                <VerifiedBadge size={14} verified />
              )}
            </View>
            {guardianSubtitle && (
              <View style={styles.subRow}>
                <Ionicons name="shield-checkmark" size={11} color={colors.verified} />
                <ThemedText style={[styles.subtitle, { color: colors.icon }]} numberOfLines={1}>
                  {guardianSubtitle}
                </ThemedText>
              </View>
            )}
          </View>
        </Pressable>

        <View style={styles.rightRow}>
          <Pressable onPress={onVideoCall} hitSlop={8} style={styles.iconBtn}>
            <Ionicons name="videocam-outline" size={22} color={colors.tint} />
          </Pressable>
          <Pressable onPress={onMenu} hitSlop={8} style={styles.iconBtn}>
            <Ionicons name="ellipsis-vertical" size={20} color={colors.tint} />
          </Pressable>
        </View>
      </View>

      {timerText && (
        <View style={[styles.timerRow, { backgroundColor: timerColor ?? colors.tint }]}>
          <Ionicons name="time-outline" size={13} color={colors.onAccent} />
          <ThemedText style={[styles.timerText, { color: colors.onAccent }]} numberOfLines={1}>
            {timerText}
          </ThemedText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  border: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  iconBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 4,
  },
  avatarRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  avatarPlaceholder: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 14,
    fontWeight: '700',
  },
  titleText: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.1,
    flexShrink: 1,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 1,
  },
  subtitle: {
    fontSize: 12,
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timerRow: {
    height: CHAT_TIMER_BANNER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
  },
  timerText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
