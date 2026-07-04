import React from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { OnboardingSlide } from '@/components/onboarding/onboarding-slide';
import { setOnboardingSeen } from '@/components/onboarding/onboarding-storage';

const TOTAL_SLIDES = 4;

function Dot({
  index,
  scrollX,
  width,
  color,
}: {
  index: number;
  scrollX: SharedValue<number>;
  width: number;
  color: string;
}) {
  const style = useAnimatedStyle(() => {
    const input = [(index - 1) * width, index * width, (index + 1) * width];
    return {
      width: interpolate(scrollX.value, input, [7, 22, 7], Extrapolation.CLAMP),
      opacity: interpolate(scrollX.value, input, [0.4, 1, 0.4], Extrapolation.CLAMP),
    };
  });
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

export default function OnboardingScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const scrollX = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  const finish = async () => {
    await setOnboardingSeen();
    router.replace('/(auth)/welcome');
  };

  const getStartedButton = (
    <PressableScale
      onPress={finish}
      hapticStyle="medium"
      scaleTo={0.97}
      style={[styles.cta, { backgroundColor: colors.tint }]}
    >
      <ThemedText style={[styles.ctaText, { color: colors.onAccent }]}>
        Get Started
      </ThemedText>
    </PressableScale>
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <StatusBar style="auto" />

      {/* Skip — top right, subtle */}
      <View style={[styles.skipWrap, { top: insets.top + 8 }]}>
        <PressableScale
          onPress={finish}
          hapticStyle="light"
          scaleTo={0.95}
          style={styles.skipBtn}
        >
          <ThemedText style={[styles.skipText, { color: colors.icon }]}>Skip</ThemedText>
        </PressableScale>
      </View>

      <Animated.ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        bounces={Platform.OS === 'ios'}
        style={styles.scroll}
      >
        <OnboardingSlide
          width={width}
          scrollX={scrollX}
          index={0}
          brand
          headline="The sacred covenant app"
          body="Its not a dating app, its a serious marriage platform for Muslims who want to do this the right way"
        />
        <OnboardingSlide
          width={width}
          scrollX={scrollX}
          index={1}
          icon="sparkles-outline"
          headline="One match at a time"
          body="No endless swiping or browsing through hundreds of profiles, our AI finds your most compatible match and presents them to you one at a time"
        />
        <OnboardingSlide
          width={width}
          scrollX={scrollX}
          index={2}
          icon="shield-checkmark-outline"
          headline="Your wali is always present"
          body="Your guardian can monitor every conversation because marriage should involve families from the very beginning"
        />
        <OnboardingSlide
          width={width}
          scrollX={scrollX}
          index={3}
          icon="gift-outline"
          headline="You pay nothing until we prove it"
          body="Its completely free until you connect, you only pay when we deliver a real match worth pursuing"
          cta={getStartedButton}
        />
      </Animated.ScrollView>

      {/* Animated dot indicators */}
      <View style={[styles.dots, { bottom: insets.bottom + 24 }]} pointerEvents="none">
        {Array.from({ length: TOTAL_SLIDES }).map((_, i) => (
          <Dot key={i} index={i} scrollX={scrollX} width={width} color={colors.tint} />
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  skipWrap: {
    position: 'absolute',
    right: 20,
    zIndex: 10,
  },
  skipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  skipText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  dots: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    height: 7,
    borderRadius: 4,
  },
  cta: {
    paddingVertical: 16,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    boxShadow: '0 6px 16px rgba(0,0,0,0.15)',
  },
  ctaText: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
