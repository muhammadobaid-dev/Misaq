import React from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type HapticStyle = 'light' | 'medium' | 'heavy' | 'none';

type PressableScaleProps = {
  onPress?: () => void;
  hapticStyle?: HapticStyle;
  scaleTo?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
} & Omit<PressableProps, 'onPress' | 'style' | 'children'>;

function triggerHaptic(style: HapticStyle) {
  // Haptics are an iOS delight per app conventions; skip elsewhere.
  if (style === 'none' || process.env.EXPO_OS !== 'ios') return;
  const map = {
    light: Haptics.ImpactFeedbackStyle.Light,
    medium: Haptics.ImpactFeedbackStyle.Medium,
    heavy: Haptics.ImpactFeedbackStyle.Heavy,
  } as const;
  Haptics.impactAsync(map[style]).catch(() => {});
}

/**
 * A Pressable that springs to `scaleTo` while held and fires haptic feedback
 * on press. Reusable primitive for tactile buttons across the app.
 */
export function PressableScale({
  onPress,
  hapticStyle = 'light',
  scaleTo = 0.9,
  disabled = false,
  style,
  children,
  ...rest
}: PressableScaleProps) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={() => {
        scale.value = withSpring(scaleTo, { damping: 15, stiffness: 300 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 15, stiffness: 300 });
      }}
      onPress={() => {
        if (disabled) return;
        triggerHaptic(hapticStyle);
        onPress?.();
      }}
      style={[style, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}
