import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import LottieView from 'lottie-react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type CompletionCelebrationProps = {
  onGetStarted: () => void;
};

export function CompletionCelebration({ onGetStarted }: CompletionCelebrationProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  // Centerpiece: success haptic + checkmark + Bismillah spring in.
  const check = useSharedValue(0);
  const text = useSharedValue(0);
  useEffect(() => {
    check.value = withSpring(1, { damping: 10, stiffness: 140 });
    text.value = withDelay(200, withSpring(1, { damping: 16, stiffness: 150 }));
    if (process.env.EXPO_OS === 'ios') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  }, [check, text]);

  const checkStyle = useAnimatedStyle(() => ({
    opacity: interpolate(check.value, [0, 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(check.value, [0, 1], [0.4, 1]) }],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: interpolate(text.value, [0, 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(text.value, [0, 1], [20, 0]) }],
  }));

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]}>
      {/* Full-screen celebration Lottie behind the centerpiece. Plays once. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <LottieView
          source={require('@/assets/animations/celebration.json')}
          autoPlay
          loop={false}
          resizeMode="cover"
          style={StyleSheet.absoluteFill}
        />
      </View>

      <Animated.View style={[styles.center, checkStyle]}>
        <Ionicons name="checkmark-circle" size={120} color={colors.tint} />
      </Animated.View>

      <Animated.View style={[styles.copy, textStyle]}>
        <ThemedText style={[styles.bismillah, { color: colors.tint }]}>
          بسم الله الرحمن الرحيم
        </ThemedText>
        <ThemedText type="subtitle" style={styles.heading}>
          Your profile is ready
        </ThemedText>
        <ThemedText style={[styles.message, { color: colors.icon }]}>
          You are all set to begin your search InshAllah
        </ThemedText>
      </Animated.View>

      <Animated.View style={[styles.buttonWrap, textStyle]}>
        <PressableScale
          onPress={onGetStarted}
          hapticStyle="medium"
          scaleTo={0.97}
          style={[styles.button, { backgroundColor: colors.tint }]}
        >
          <ThemedText style={[styles.buttonText, { color: colors.onAccent }]}>
            Get Started
          </ThemedText>
        </PressableScale>
      </Animated.View>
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
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  copy: {
    alignItems: 'center',
    gap: 10,
    marginBottom: 32,
  },
  bismillah: {
    fontSize: 30,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 44,
  },
  heading: {
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
  message: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 8,
  },
  buttonWrap: {
    width: '100%',
    paddingHorizontal: 24,
  },
  button: {
    paddingVertical: 16,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    boxShadow: '0 6px 16px rgba(0,0,0,0.15)',
  },
  buttonText: {
    fontSize: 17,
    fontWeight: '700',
  },
});
