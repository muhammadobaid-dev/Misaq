import React, { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

type AuthTextInputProps = {
  icon: keyof typeof Ionicons.glyphMap;
  placeholder: string;
  value: string;
  onChangeText: (v: string) => void;
  /** When true, masks input and renders an eye-toggle trailing icon. */
  secureTextEntry?: boolean;
  keyboardType?: TextInputProps['keyboardType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoComplete?: TextInputProps['autoComplete'];
  autoCorrect?: boolean;
  textContentType?: TextInputProps['textContentType'];
  returnKeyType?: TextInputProps['returnKeyType'];
  onSubmitEditing?: () => void;
  /** Truthy → red border, horizontal shake on truthy-edge, inline error line. */
  error?: string | null;
  editable?: boolean;
};

/**
 * Branded auth input. Icon-prefixed, animated focus border (border ↔ tint +
 * gentle scale 1 → 1.005), optional eye-toggle for passwords, and an error
 * shake-and-recolour on validation failure. Same focus pattern as
 * components/form/form-text-input.tsx — adapted for plain useState forms.
 */
export function AuthTextInput({
  icon,
  placeholder,
  value,
  onChangeText,
  secureTextEntry = false,
  keyboardType,
  autoCapitalize,
  autoComplete,
  autoCorrect = true,
  textContentType,
  returnKeyType,
  onSubmitEditing,
  error,
  editable = true,
}: AuthTextInputProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  // Focus animation
  const focusProgress = useSharedValue(0);
  useEffect(() => {
    focusProgress.value = withTiming(focused ? 1 : 0, {
      duration: 200,
      easing: Easing.out(Easing.cubic),
    });
  }, [focused, focusProgress]);

  // Shake on error-edge — fire only on falsy → truthy transition.
  const shake = useSharedValue(0);
  const prevErrorRef = useRef<string | null | undefined>(error);
  useEffect(() => {
    const prev = prevErrorRef.current;
    if (error && !prev) {
      shake.value = withSequence(
        withTiming(-8, { duration: 50 }),
        withTiming(8, { duration: 50 }),
        withTiming(-8, { duration: 50 }),
        withTiming(8, { duration: 50 }),
        withTiming(0, { duration: 50 }),
      );
    }
    prevErrorRef.current = error;
  }, [error, shake]);

  const animatedContainerStyle = useAnimatedStyle(() => {
    const borderColor = error
      ? colors.error
      : interpolateColor(
          focusProgress.value,
          [0, 1],
          [colors.border, colors.tint],
        );
    return {
      borderColor,
      transform: [
        { translateX: shake.value },
        { scale: interpolate(focusProgress.value, [0, 1], [1, 1.005]) },
      ],
    };
  });

  return (
    <View>
      <Animated.View
        style={[
          styles.container,
          { backgroundColor: colors.background },
          animatedContainerStyle,
        ]}
      >
        <Ionicons name={icon} size={20} color={colors.icon} style={styles.prefixIcon} />
        <AnimatedTextInput
          style={[styles.input, { color: colors.text }]}
          placeholder={placeholder}
          placeholderTextColor={colors.icon}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          secureTextEntry={secureTextEntry && !revealed}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          autoCorrect={autoCorrect}
          textContentType={textContentType}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          editable={editable}
        />
        {secureTextEntry && (
          <Pressable
            onPress={() => setRevealed((v) => !v)}
            hitSlop={8}
            style={styles.trailingBtn}
          >
            <Ionicons
              name={revealed ? 'eye-outline' : 'eye-off-outline'}
              size={20}
              color={colors.icon}
            />
          </Pressable>
        )}
      </Animated.View>
      {error ? (
        <ThemedText style={[styles.errorText, { color: colors.error }]}>
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 54,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  prefixIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 0, // height is locked by container; avoid extra vertical padding
  },
  trailingBtn: {
    marginLeft: 8,
    padding: 2,
  },
  errorText: {
    fontSize: 12,
    marginTop: 6,
    marginLeft: 4,
  },
});
