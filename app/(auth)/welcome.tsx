import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { AuthPrimaryButton } from '@/components/auth/auth-primary-button';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type Highlight = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
};

const HIGHLIGHTS: Highlight[] = [
  { icon: 'shield-checkmark-outline', label: 'Wali involved' },
  { icon: 'sparkles-outline', label: 'AI matching' },
  { icon: 'wallet-outline', label: 'Win then pay' },
];

export default function WelcomeScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  // Meem mark scale-in on mount
  const meemScale = useSharedValue(0.85);
  const meemOpacity = useSharedValue(0);
  useEffect(() => {
    meemScale.value = withSpring(1, { damping: 12, stiffness: 140 });
    meemOpacity.value = withTiming(1, { duration: 300 });
  }, [meemScale, meemOpacity]);
  const meemScaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: meemScale.value }],
    opacity: meemOpacity.value,
  }));

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      {/* Soft brand gradient wash — orange tint at the top fading to background */}
      <LinearGradient
        colors={[colors.tint + '08', colors.background]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      <View style={styles.heroBlock}>
        <Animated.View style={[styles.meemCircle, meemScaleStyle]}>
          <LinearGradient
            colors={[colors.tint + '33', colors.tint + '0D']}
            style={StyleSheet.absoluteFill}
          />
          <ThemedText style={[styles.meemGlyph, { color: colors.tint }]}>م</ThemedText>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(150).springify().damping(18).stiffness(170)}>
          <ThemedText
            style={styles.appName}
            numberOfLines={1}
            adjustsFontSizeToFit={false}
          >
            Misaq
          </ThemedText>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(250).springify().damping(18).stiffness(170)}>
          <ThemedText style={[styles.tagline, { color: colors.icon }]}>The sacred covenant app</ThemedText>
        </Animated.View>
      </View>

      {/* Three quick brand promises filling the gap between hero and buttons. */}
      <Animated.View
        entering={FadeIn.delay(350).duration(400)}
        style={styles.highlightsRow}
      >
        {HIGHLIGHTS.map(({ icon, label }) => (
          <View key={label} style={styles.highlightItem}>
            <View style={styles.highlightCircle}>
              <LinearGradient
                colors={[colors.tint + '26', colors.tint + '0D']}
                style={StyleSheet.absoluteFill}
              />
              <Ionicons name={icon} size={16} color={colors.tint} />
            </View>
            <ThemedText style={[styles.highlightLabel, { color: colors.icon }]}>
              {label}
            </ThemedText>
          </View>
        ))}
      </Animated.View>

      <View style={styles.buttonStack}>
        <Animated.View entering={FadeInUp.delay(0).duration(450)}>
          <AuthPrimaryButton
            label="Create Account"
            onPress={() => router.push('/(auth)/sign-up')}
          />
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(100).duration(450)}>
          <AuthPrimaryButton
            variant="outlined"
            label="Sign In"
            onPress={() => router.push('/(auth)/sign-in')}
          />
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(200).duration(450)} style={styles.waliLinkWrap}>
          <Pressable
            onPress={() => router.push('/(auth)/wali-signup' as any)}
            hitSlop={8}
          >
            <ThemedText style={[styles.waliLink, { color: colors.icon }]}>
              I am a Wali (Guardian)
            </ThemedText>
          </Pressable>
        </Animated.View>
      </View>

      {/* TODO: wire /terms and /privacy routes when those screens exist */}
      <ThemedText style={[styles.terms, { color: colors.icon }]}>
        By continuing you agree to our{' '}
        <ThemedText style={[styles.termsAccent, { color: colors.tint }]}>Terms</ThemedText>
        {' '}and{' '}
        <ThemedText style={[styles.termsAccent, { color: colors.tint }]}>Privacy Policy</ThemedText>
      </ThemedText>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  heroBlock: {
    alignItems: 'center',
    marginTop: 80,
  },
  meemCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  meemGlyph: {
    fontSize: 70,
    lineHeight: 80,
    fontWeight: '600',
  },
  appName: {
    fontSize: 48,
    lineHeight: 60,
    fontWeight: '700',
    letterSpacing: 0.3,
    marginTop: 4,
    paddingBottom: 4,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 20,
    marginTop: 10,
    textAlign: 'center',
  },
  // Three feature highlights sandwiched between hero and buttons.
  highlightsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 24,
    marginTop: 'auto',
    marginBottom: 24,
  },
  highlightItem: {
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  highlightCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  highlightLabel: {
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  buttonStack: {
    paddingHorizontal: 24,
    gap: 14,
    marginBottom: 24,
  },
  waliLinkWrap: {
    alignItems: 'center',
    marginTop: 8,
  },
  waliLink: {
    fontSize: 14,
    fontWeight: '500',
  },
  terms: {
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 32,
    marginBottom: 16,
    lineHeight: 18,
  },
  termsAccent: {
    fontSize: 12,
    fontWeight: '600',
  },
});
