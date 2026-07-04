import React, { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import LottieView from 'lottie-react-native';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type MatchSkeletonProps = {
  /** Optional caption rendered below the card. When set, the two line-shimmers
   *  are replaced by this label — used by the pass-cooldown state on Home. */
  label?: string;
  /** When set together with `label`, renders a circular countdown ring below
   *  the label counting down from this many seconds to 0. */
  countdownSeconds?: number;
};

/**
 * Full-screen shimmer placeholder shown while the next match loads.
 * A translucent band sweeps horizontally across a card-shaped placeholder.
 */
export function MatchSkeleton({ label, countdownSeconds }: MatchSkeletonProps = {}) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: 1100, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(progress);
  }, [progress]);

  const bandStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -width + progress.value * (2 * width) }],
  }));

  // The sweeping highlight: transparent → soft white → transparent.
  const highlight =
    colorScheme === 'light' ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.10)';

  const Band = () => (
    <Animated.View style={[StyleSheet.absoluteFill, bandStyle]} pointerEvents="none">
      <LinearGradient
        colors={['transparent', highlight, 'transparent']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );

  return (
    <View
      style={[
        styles.stage,
        { backgroundColor: colors.background, paddingTop: insets.top + 8 },
      ]}
    >
      <View style={[styles.card, { backgroundColor: colors.border }]}>
        <Band />
      </View>
      {label ? (
        <View style={styles.labelGroup}>
          <LottieView
            source={require('@/assets/animations/searching.json')}
            autoPlay
            loop
            style={styles.searchingLottie}
          />
          <ThemedText style={[styles.label, { color: colors.icon }]}>
            {label}
          </ThemedText>
          {countdownSeconds ? (
            <CountdownRing seconds={countdownSeconds} colors={colors} />
          ) : null}
        </View>
      ) : (
        <View style={styles.lines}>
          <View style={[styles.line, { width: '55%', backgroundColor: colors.border }]}>
            <Band />
          </View>
          <View style={[styles.line, { width: '35%', height: 14, backgroundColor: colors.border }]}>
            <Band />
          </View>
        </View>
      )}
    </View>
  );
}

// ─── CountdownRing ─────────────────────────────────────────────────
// Subtle circular drain: the tint-coloured arc shortens from full to empty
// over `seconds`. A separate per-second ticker drives the integer at the
// centre. Both start on mount; both are cleaned up on unmount, so leaving
// the screen mid-countdown doesn't leak intervals or worklets.

const RING_SIZE = 56;
const RING_STROKE = 3;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function CountdownRing({
  seconds,
  colors,
}: {
  seconds: number;
  colors: typeof Colors.light;
}) {
  const progress = useSharedValue(0);
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    progress.value = 0;
    progress.value = withTiming(1, {
      duration: seconds * 1000,
      easing: Easing.linear,
    });
    setRemaining(seconds);
    const interval = setInterval(() => {
      setRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => {
      cancelAnimation(progress);
      clearInterval(interval);
    };
  }, [seconds, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: RING_CIRCUMFERENCE * progress.value,
  }));

  return (
    <View style={styles.ringWrap}>
      <Svg
        width={RING_SIZE}
        height={RING_SIZE}
        style={styles.ringSvg}
      >
        {/* Static track */}
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          stroke={colors.border}
          strokeWidth={RING_STROKE}
          fill="none"
        />
        {/* Draining arc — rotated so the seam sits at 12 o'clock */}
        <AnimatedCircle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RING_RADIUS}
          stroke={colors.tint}
          strokeWidth={RING_STROKE}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={RING_CIRCUMFERENCE}
          animatedProps={animatedProps}
          originX={RING_SIZE / 2}
          originY={RING_SIZE / 2}
          rotation={-90}
        />
      </Svg>
      <ThemedText style={[styles.ringNumber, { color: colors.icon }]}>
        {remaining}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    paddingHorizontal: 12,
    paddingBottom: 120,
  },
  card: {
    flex: 1,
    borderRadius: 24,
    overflow: 'hidden',
  },
  lines: {
    paddingTop: 16,
    gap: 10,
  },
  line: {
    height: 22,
    borderRadius: 8,
    overflow: 'hidden',
  },
  labelGroup: {
    marginTop: 18,
    alignItems: 'center',
  },
  searchingLottie: {
    width: 64,
    height: 64,
    marginBottom: 8,
  },
  label: {
    fontSize: 14,
    textAlign: 'center',
  },
  ringWrap: {
    marginTop: 14,
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringSvg: {
    position: 'absolute',
  },
  ringNumber: {
    fontSize: 18,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
