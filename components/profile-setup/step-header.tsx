import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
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
import { useProfileSetup } from '@/contexts/profile-setup';

type StepHeaderProps = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
};

function deriveEncouragement(step: number, totalSteps: number): string | null {
  if (step === totalSteps) return 'Last step';
  if (step === totalSteps - 1) return 'Almost there';
  return null;
}

export function StepHeader({ icon, title, subtitle }: StepHeaderProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { currentStep, totalSteps } = useProfileSetup();
  // Clamp like progress-bar — male users skip step 8, so currentStep can be 9
  // while totalSteps is 8. Display 8 of 8 in that case.
  const displayStep = Math.min(currentStep, totalSteps);
  const encouragement = deriveEncouragement(displayStep, totalSteps);

  // Icon circle scales in on mount.
  const iconScale = useSharedValue(0.7);
  const iconOpacity = useSharedValue(0);
  useEffect(() => {
    iconScale.value = withSpring(1, { damping: 12, stiffness: 140 });
    iconOpacity.value = withTiming(1, { duration: 200 });
  }, [iconScale, iconOpacity]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.value }],
    opacity: iconOpacity.value,
  }));

  return (
    <View style={styles.wrap}>
      <Animated.View style={[styles.iconCircle, iconStyle]}>
        <LinearGradient
          colors={[colors.tint + '33', colors.tint + '0D']}
          style={StyleSheet.absoluteFill}
        />
        <Ionicons name={icon} size={36} color={colors.tint} />
      </Animated.View>

      <Animated.View entering={FadeInDown.springify().damping(18).stiffness(170)}>
        <ThemedText style={[styles.stepLabel, { color: colors.icon }]}>
          {`STEP ${displayStep} OF ${totalSteps}`}
        </ThemedText>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(60).springify().damping(18).stiffness(170)}>
        <ThemedText style={styles.title}>{title}</ThemedText>
      </Animated.View>

      {subtitle ? (
        <Animated.View entering={FadeInDown.delay(120).springify().damping(18).stiffness(170)}>
          <ThemedText style={[styles.subtitle, { color: colors.icon }]}>{subtitle}</ThemedText>
        </Animated.View>
      ) : null}

      {encouragement ? (
        <Animated.View entering={FadeInDown.delay(180).springify().damping(18).stiffness(170)}>
          <ThemedText style={[styles.encouragement, { color: colors.tint }]}>
            ✨ {encouragement}
          </ThemedText>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    marginBottom: 24,
    gap: 6,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 14,
  },
  stepLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: 0.2,
    textAlign: 'center',
    marginTop: 2,
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 4,
    paddingHorizontal: 12,
  },
  encouragement: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 8,
  },
});
