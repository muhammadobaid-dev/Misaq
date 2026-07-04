import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type ReVerificationModalProps = {
  visible: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function ReVerificationModal({ visible, onCancel, onConfirm }: ReVerificationModalProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: colors.background }]}>
          <Ionicons
            name="shield-checkmark-outline"
            size={48}
            color={colors.tint}
            style={styles.icon}
          />

          <ThemedText type="subtitle" style={styles.title}>
            Re-verification Required
          </ThemedText>

          <ThemedText style={[styles.body, { color: colors.icon }]}>
            Changing your name, location, or photos requires re-verification of your identity.
            Your profile will be paused from matching until you complete verification again.
          </ThemedText>

          <View style={styles.buttons}>
            <Pressable
              onPress={onCancel}
              style={[styles.button, styles.cancelButton, { borderColor: colors.border }]}
            >
              <ThemedText style={[styles.cancelText, { color: colors.text }]}>Cancel</ThemedText>
            </Pressable>

            <Pressable
              onPress={onConfirm}
              style={[styles.button, styles.confirmButton, { backgroundColor: colors.tint }]}
            >
              <ThemedText style={[styles.confirmText, { color: colors.onAccent }]}>Continue & Re-verify</ThemedText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  icon: {
    marginBottom: 16,
  },
  title: {
    textAlign: 'center',
    marginBottom: 12,
  },
  body: {
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
    fontSize: 15,
  },
  buttons: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButton: {
    borderWidth: 1,
  },
  cancelText: {
    fontSize: 16,
    fontWeight: '600',
  },
  confirmButton: {},
  confirmText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
