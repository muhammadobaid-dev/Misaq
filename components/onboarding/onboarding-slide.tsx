import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type OnboardingSlideProps = {
  width: number;
  scrollX: SharedValue<number>;
  index: number;
  headline: string;
  body: string;
  /** Used by slides 2–4. Slide 1 sets `brand` instead. */
  icon?: keyof typeof Ionicons.glyphMap;
  /** Slide 1: render the Misaq wordmark instead of an icon-in-circle. */
  brand?: boolean;
  /** Slide 4: optional Get Started button rendered at the bottom of this slide. */
  cta?: React.ReactNode;
};

export function OnboardingSlide({
  width,
  scrollX,
  index,
  headline,
  body,
  icon,
  brand,
  cta,
}: OnboardingSlideProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  // Content settles to fully visible when this slide is centered;
  // fades + translates down slightly as it scrolls away.
  const contentStyle = useAnimatedStyle(() => {
    const distance = Math.abs(scrollX.value - index * width);
    const t = Math.min(1, distance / Math.max(1, width));
    return {
      opacity: interpolate(t, [0, 1], [1, 0.35], Extrapolation.CLAMP),
      transform: [{ translateY: interpolate(t, [0, 1], [0, 24], Extrapolation.CLAMP) }],
    };
  });

  return (
    <View style={[styles.slide, { width }]}>
      <Animated.View style={[styles.content, contentStyle]}>
        {brand ? (
          <View style={styles.wordmarkWrap}>
            <LinearGradient
              colors={[colors.tint + '33', colors.tint + '00']}
              style={styles.brandBackdrop}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
            />
            <ThemedText
              style={[styles.wordmark, { color: colors.tint }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              Misaq
            </ThemedText>
          </View>
        ) : (
          icon && (
            <View style={styles.iconCircle}>
              <LinearGradient
                colors={[colors.tint + '33', colors.tint + '0D']}
                style={StyleSheet.absoluteFill}
              />
              <Ionicons name={icon} size={56} color={colors.tint} />
            </View>
          )
        )}

        <ThemedText style={styles.headline}>{headline}</ThemedText>
        <ThemedText style={[styles.body, { color: colors.icon }]}>{body}</ThemedText>

        {cta ? <View style={styles.ctaWrap}>{cta}</View> : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  slide: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  content: {
    alignItems: 'center',
    gap: 14,
  },
  wordmarkWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 200,
    width: 260,
    maxWidth: '100%',
    marginBottom: 24,
    paddingHorizontal: 12,
  },
  brandBackdrop: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 130,
  },
  wordmark: {
    fontSize: 56,
    fontWeight: '800',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  iconCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 24,
  },
  headline: {
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.2,
    lineHeight: 36,
  },
  body: {
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
    marginTop: 4,
    paddingHorizontal: 4,
  },
  ctaWrap: {
    width: '100%',
    marginTop: 32,
  },
});
