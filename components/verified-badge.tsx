import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type VerifiedBadgeProps = {
  size?: number;
  verified: boolean;
};

export function VerifiedBadge({ size = 18, verified }: VerifiedBadgeProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  if (!verified) return null;

  return (
    <View style={styles.container}>
      <Ionicons name="checkmark-circle" size={size} color={colors.verified} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginLeft: 4,
  },
});
