import React, { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

// Each sweep is ~1.1s — matches the cadence used by MatchSkeleton so multiple
// skeletons rendered together stay in sync visually.
const SWEEP_DURATION_MS = 1100;
const SWEEP_TRAVEL = 240; // px overshoot per side; covers any reasonable row width

type ShimmerProps = {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
};

/**
 * Block-shaped shimmer with a translucent highlight band sweeping across it.
 * Used to build skeleton screens from primitive parts.
 */
export function Shimmer({
  width = '100%',
  height = 16,
  borderRadius = 8,
  style,
}: ShimmerProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(
      withTiming(1, { duration: SWEEP_DURATION_MS, easing: Easing.linear }),
      -1,
      false,
    );
    return () => cancelAnimation(progress);
  }, [progress]);

  const bandStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -SWEEP_TRAVEL + progress.value * (2 * SWEEP_TRAVEL) },
    ],
  }));

  const highlight =
    colorScheme === 'light' ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.10)';

  return (
    <View
      style={[
        { width, height, borderRadius, backgroundColor: colors.border, overflow: 'hidden' },
        style,
      ]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, bandStyle]} pointerEvents="none">
        <LinearGradient
          colors={['transparent', highlight, 'transparent']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

/** Convenience: a circular shimmer (avatar placeholder). */
export function ShimmerCircle({ size, style }: { size: number; style?: ViewStyle }) {
  return <Shimmer width={size} height={size} borderRadius={size / 2} style={style} />;
}

/** Convenience: a single text-line shimmer. */
export function ShimmerLine({
  width = '100%',
  height = 12,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  style?: ViewStyle;
}) {
  return <Shimmer width={width} height={height} borderRadius={6} style={style} />;
}
