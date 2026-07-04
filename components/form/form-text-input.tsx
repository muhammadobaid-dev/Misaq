import React, { useEffect, useState } from 'react';
import { Controller, Control, FieldValues, Path } from 'react-hook-form';
import { StyleSheet, TextInput, TextInputProps, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type Props<T extends FieldValues> = {
  control: Control<T>;
  name: Path<T>;
  label: string;
  multiline?: boolean;
  maxLength?: number;
  showCharCount?: boolean;
} & Omit<TextInputProps, 'value' | 'onChangeText'>;

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

/**
 * Internal sub-component so we can use React hooks (`useState`, Reanimated)
 * inside the Controller's render callback without violating the rules-of-hooks.
 */
function FocusableInput({
  value,
  onChangeText,
  onBlur,
  multiline,
  maxLength,
  hasError,
  inputProps,
}: {
  value: string;
  onChangeText: (s: string) => void;
  onBlur: () => void;
  multiline?: boolean;
  maxLength?: number;
  hasError: boolean;
  inputProps: Omit<TextInputProps, 'value' | 'onChangeText' | 'onBlur' | 'multiline' | 'maxLength'>;
}) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const [focused, setFocused] = useState(false);

  const focusProgress = useSharedValue(0);
  useEffect(() => {
    focusProgress.value = withTiming(focused ? 1 : 0, {
      duration: 200,
      easing: Easing.out(Easing.cubic),
    });
  }, [focused, focusProgress]);

  const animatedInputStyle = useAnimatedStyle(() => {
    // Error always wins over the focus crossfade.
    if (hasError) {
      return {
        borderColor: colors.error,
        transform: [{ scale: 1 }],
      };
    }
    return {
      borderColor: interpolateColor(
        focusProgress.value,
        [0, 1],
        [colors.border, colors.tint],
      ),
      transform: [
        { scale: interpolate(focusProgress.value, [0, 1], [1, 1.005]) },
      ],
    };
  });

  return (
    <AnimatedTextInput
      placeholderTextColor={colors.icon}
      {...inputProps}
      style={[
        styles.input,
        multiline && styles.multiline,
        {
          color: colors.text,
          backgroundColor: colors.background,
        },
        animatedInputStyle,
      ]}
      value={value}
      onChangeText={onChangeText}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        onBlur();
      }}
      multiline={multiline}
      maxLength={maxLength}
    />
  );
}

export function FormTextInput<T extends FieldValues>({
  control,
  name,
  label,
  multiline,
  maxLength,
  showCharCount,
  ...rest
}: Props<T>) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, onBlur, value }, fieldState: { error } }) => (
        <View style={styles.container}>
          <ThemedText style={styles.label}>{label}</ThemedText>
          <FocusableInput
            value={value ?? ''}
            onChangeText={onChange}
            onBlur={onBlur}
            multiline={multiline}
            maxLength={maxLength}
            hasError={!!error}
            inputProps={rest}
          />
          {(showCharCount || (maxLength && multiline)) && (
            <ThemedText style={[styles.charCount, { color: colors.icon }]}>
              {(value ?? '').length}
              {maxLength ? `/${maxLength}` : ''} characters
            </ThemedText>
          )}
          {error && (
            <ThemedText style={[styles.error, { color: colors.error }]}>
              {error.message}
            </ThemedText>
          )}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    borderCurve: 'continuous',
    padding: 14,
    fontSize: 16,
  },
  multiline: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  charCount: {
    fontSize: 12,
    textAlign: 'right',
    marginTop: 4,
  },
  error: {
    fontSize: 12,
    marginTop: 4,
  },
});
