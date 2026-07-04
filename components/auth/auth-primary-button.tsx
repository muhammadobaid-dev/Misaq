import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type AuthPrimaryButtonProps = {
  label: string;
  loading?: boolean;
  disabled?: boolean;
  onPress: () => void;
  variant?: 'filled' | 'outlined';
};

/**
 * The single button shape for auth flows. Filled (orange) or outlined (orange
 * border, transparent bg). Inline ActivityIndicator replaces the label during
 * loading — no separate overlay. PressableScale gives the scale-on-press feel
 * + a medium iOS haptic.
 */
export function AuthPrimaryButton({
  label,
  loading = false,
  disabled = false,
  onPress,
  variant = 'filled',
}: AuthPrimaryButtonProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const isFilled = variant === 'filled';
  const isDisabled = disabled || loading;

  const containerStyle = [
    styles.button,
    isFilled
      ? {
          backgroundColor: colors.tint,
          boxShadow: '0 6px 16px rgba(255,87,34,0.25)',
        }
      : {
          backgroundColor: 'transparent',
          borderWidth: 1,
          borderColor: colors.tint,
        },
    isDisabled && { opacity: 0.6 },
  ];

  return (
    <PressableScale
      onPress={isDisabled ? () => {} : onPress}
      disabled={isDisabled}
      hapticStyle="medium"
      scaleTo={0.97}
      style={containerStyle}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator
            size="small"
            color={isFilled ? colors.onAccent : colors.tint}
          />
        ) : (
          <ThemedText
            style={[
              styles.label,
              { color: isFilled ? colors.onAccent : colors.tint },
            ]}
          >
            {label}
          </ThemedText>
        )}
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 54,
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
