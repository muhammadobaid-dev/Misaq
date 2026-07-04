import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type PasswordStrengthBarProps = {
  password: string;
};

type Tier = 'hidden' | 'weak' | 'fair' | 'good' | 'strong';

/** Map password → strength tier. Length-first, complexity-as-bonus. */
function getTier(password: string): Tier {
  if (!password) return 'hidden';
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const categories = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;
  const len = password.length;

  if (len >= 12) return 'strong';
  if (len >= 8 && categories >= 3) return 'strong';
  if (len >= 6 && hasLower && hasUpper && hasDigit) return 'good';
  if (len >= 8) return 'good';
  if (len >= 6) return 'fair';
  return 'weak';
}

const TIER_PROGRESS: Record<Tier, number> = {
  hidden: 0,
  weak: 0.25,
  fair: 0.5,
  good: 0.75,
  strong: 1,
};

const TIER_LABEL: Record<Tier, string> = {
  hidden: '',
  weak: 'Weak',
  fair: 'Fair',
  good: 'Good',
  strong: 'Strong',
};

export function PasswordStrengthBar({ password }: PasswordStrengthBarProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const tier = useMemo(() => getTier(password), [password]);
  const target = TIER_PROGRESS[tier];

  const progress = useSharedValue(target);

  useEffect(() => {
    progress.value = withTiming(target, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
    });
  }, [target, progress]);

  // colour ramp: weak → fair → good → strong
  const fillStyle = useAnimatedStyle(() => {
    const backgroundColor = interpolateColor(
      progress.value,
      [0.25, 0.5, 0.75, 1],
      [colors.error, colors.amber, colors.amber, colors.success],
    );
    return {
      width: `${progress.value * 100}%`,
      backgroundColor,
    };
  });

  if (tier === 'hidden') return null;

  const labelColour =
    tier === 'weak'
      ? colors.error
      : tier === 'fair'
        ? colors.amber
        : tier === 'good'
          ? colors.amber
          : colors.success;

  return (
    <View style={styles.wrap}>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <Animated.View style={[styles.fill, fillStyle]} />
      </View>
      <ThemedText style={[styles.label, { color: labelColour }]}>
        {TIER_LABEL[tier]}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 8,
    marginLeft: 4,
  },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 2,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
  },
});
