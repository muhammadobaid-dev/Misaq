import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import LottieView from 'lottie-react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type EmptyStateProps = {
  /** Ionicons glyph for the tinted gradient circle. Used only when
   *  `lottieSource` is not provided. */
  icon?: keyof typeof Ionicons.glyphMap;
  /** Optional Lottie source — wins over `icon` when both are present. The
   *  gradient icon circle is NOT rendered in this branch; Lottie animations
   *  come with their own visual identity. */
  lottieSource?: any;
  /** Size in px for the Lottie. Defaults to 80. */
  lottieSize?: number;
  /** Whether the Lottie loops. Defaults to true. */
  lottieLoop?: boolean;
  title: string;
  subtitle?: string;
  /** Optional CTA — typically a Pressable from the caller. */
  cta?: React.ReactNode;
};

/**
 * Branded empty-state layout — tinted gradient icon circle (or a Lottie),
 * headline, subtitle, optional CTA. Mirrors the StepHeader rhythm at a smaller
 * scale so non-hero surfaces stay on-brand without dominating the screen.
 */
export function EmptyState({
  icon,
  lottieSource,
  lottieSize = 80,
  lottieLoop = true,
  title,
  subtitle,
  cta,
}: EmptyStateProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  // Icon springs in from a slightly compressed scale (icon path only — the
  // Lottie has its own autoPlay entrance).
  const iconScale = useSharedValue(0.7);
  const iconOpacity = useSharedValue(0);
  useEffect(() => {
    if (lottieSource) return;
    iconScale.value = withSpring(1, { damping: 12, stiffness: 140 });
    iconOpacity.value = withTiming(1, { duration: 200 });
  }, [lottieSource, iconScale, iconOpacity]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.value }],
    opacity: iconOpacity.value,
  }));

  return (
    <View style={styles.wrap}>
      {lottieSource ? (
        <View style={{ width: lottieSize, height: lottieSize, marginBottom: 18 }}>
          <LottieView
            source={lottieSource}
            autoPlay
            loop={lottieLoop}
            style={{ width: lottieSize, height: lottieSize }}
          />
        </View>
      ) : icon ? (
        <Animated.View style={[styles.iconCircle, iconStyle]}>
          <LinearGradient
            colors={[colors.tint + '33', colors.tint + '0D']}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name={icon} size={32} color={colors.tint} />
        </Animated.View>
      ) : null}

      <Animated.View entering={FadeInDown.springify().damping(18).stiffness(170)}>
        <ThemedText style={styles.title}>{title}</ThemedText>
      </Animated.View>

      {subtitle ? (
        <Animated.View entering={FadeInDown.delay(60).springify().damping(18).stiffness(170)}>
          <ThemedText style={[styles.subtitle, { color: colors.icon }]}>{subtitle}</ThemedText>
        </Animated.View>
      ) : null}

      {cta ? <View style={styles.ctaWrap}>{cta}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 18,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    letterSpacing: 0.1,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 16,
  },
  ctaWrap: {
    marginTop: 24,
  },
});
