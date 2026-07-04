import React from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type LockedFieldProps = {
  label: string;
  value: string;
  alertMessage?: string;
};

export function LockedField({ label, value, alertMessage }: LockedFieldProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const handlePress = () => {
    Alert.alert(
      'Cannot Edit',
      alertMessage ??
        'This field cannot be changed after profile creation. Please contact support if you need to update this.',
    );
  };

  return (
    <Pressable onPress={handlePress} style={styles.wrapper}>
      <ThemedText style={[styles.label, { color: colors.icon }]}>{label}</ThemedText>
      <ThemedView
        style={[
          styles.valueContainer,
          { backgroundColor: colors.cardBackground, borderColor: colors.border },
        ]}
      >
        <ThemedText style={[styles.value, { color: colors.icon }]}>{value || '—'}</ThemedText>
        <Ionicons name="lock-closed" size={16} color={colors.icon} />
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 16,
    opacity: 0.6,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 6,
  },
  valueContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  value: {
    fontSize: 16,
    flex: 1,
  },
});
