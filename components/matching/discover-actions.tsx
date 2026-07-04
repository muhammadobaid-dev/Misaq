import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type DiscoverActionsProps = {
  onPass: () => void;
  onInterested: () => void;
  disabled?: boolean;
};

export function DiscoverActions({ onPass, onInterested, disabled = false }: DiscoverActionsProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  return (
    <View style={styles.row}>
      <View style={styles.item}>
        <PressableScale
          onPress={onPass}
          disabled={disabled}
          hapticStyle="light"
          style={[
            styles.btn,
            styles.passBtn,
            { backgroundColor: colors.background, borderColor: colors.border },
          ]}
        >
          <Ionicons name="close" size={32} color={colors.error} />
        </PressableScale>
        <ThemedText style={[styles.label, { color: colors.icon }]}>Pass</ThemedText>
      </View>

      <View style={styles.item}>
        <PressableScale
          onPress={onInterested}
          disabled={disabled}
          hapticStyle="medium"
          style={[styles.btn, styles.interestedBtn, { backgroundColor: colors.tint }]}
        >
          <Ionicons name="heart" size={36} color={colors.onAccent} />
        </PressableScale>
        <ThemedText style={[styles.label, { color: colors.icon }]}>Interested</ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-start',
    gap: 56,
    paddingTop: 14,
  },
  item: {
    alignItems: 'center',
    gap: 7,
  },
  btn: {
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 999,
    boxShadow: '0 6px 16px rgba(0,0,0,0.18)',
  },
  passBtn: {
    width: 62,
    height: 62,
    borderWidth: 1.5,
  },
  interestedBtn: {
    width: 70,
    height: 70,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
});
