import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type DetailRowProps = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  /** When null/empty, the entire row is skipped — keeps caller JSX flat. */
  value: string | null | undefined;
  /** Suppresses the bottom separator. The caller is responsible for marking
   *  the last *rendered* row, since rows with null values are skipped. */
  isLast?: boolean;
};

/**
 * Generic label/value row used inside ProfileSectionCard. Icon + label on the
 * left, right-aligned value on the right, hairline separator below.
 */
export function DetailRow({ icon, label, value, isLast = false }: DetailRowProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  if (!value) return null;

  return (
    <View
      style={[
        styles.row,
        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
      ]}
    >
      <View style={styles.left}>
        <Ionicons name={icon} size={20} color={colors.icon} />
        <ThemedText style={[styles.label, { color: colors.icon }]}>{label}</ThemedText>
      </View>
      <ThemedText style={[styles.value, { color: colors.text }]} numberOfLines={2}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    gap: 12,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 0,
  },
  label: {
    fontSize: 14,
  },
  value: {
    fontSize: 15,
    fontWeight: '500',
    textAlign: 'right',
    flexShrink: 1,
  },
});
