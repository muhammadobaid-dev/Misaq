import React, { useCallback, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export const PASS_REASONS = [
  { value: 'not_attracted', label: 'Not attracted' },
  { value: 'too_far_away', label: 'Too far away' },
  { value: 'different_religious_level', label: 'Different religious level' },
  { value: 'different_life_goals', label: 'Different life goals' },
  { value: 'age_preference', label: "Age doesn't match my preference" },
  { value: 'incomplete_profile', label: 'Profile seems incomplete' },
  { value: 'profile_seems_fake', label: 'Profile seems fake' },
  { value: 'wrong_match', label: 'Wrong match shown' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
] as const;

export type PassReason = (typeof PASS_REASONS)[number]['value'];

type Props = {
  visible: boolean;
  onSubmit: (reason: PassReason) => void;
  onSkip: () => void;
};

export function PassFeedbackModal({ visible, onSubmit, onSkip }: Props) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const [showThanks, setShowThanks] = useState(false);

  const handleSelect = useCallback(
    (reason: PassReason) => {
      setShowThanks(true);
      setTimeout(() => {
        setShowThanks(false);
        onSubmit(reason);
      }, 300);
    },
    [onSubmit]
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onSkip}
    >
      <Pressable style={styles.overlay} onPress={onSkip}>
        <Pressable
          style={[styles.card, { backgroundColor: colors.background }]}
          onPress={(e) => e.stopPropagation()}
        >
          {showThanks ? (
            <View style={styles.thanksContainer}>
              <ThemedText type="subtitle" style={styles.thanksText}>
                Thanks!
              </ThemedText>
            </View>
          ) : (
            <>
              <View style={[styles.handle, { backgroundColor: colors.border }]} />
              <ThemedText type="defaultSemiBold" style={styles.title}>
                Help us find better matches for you
              </ThemedText>
              <ThemedText style={[styles.subtitle, { color: colors.icon }]}>
                This is optional and anonymous
              </ThemedText>

              <View style={styles.chipsContainer}>
                {PASS_REASONS.map((reason) => (
                  <Pressable
                    key={reason.value}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: colors.cardBackground,
                        borderColor: colors.border,
                      },
                    ]}
                    onPress={() => handleSelect(reason.value)}
                  >
                    <ThemedText style={styles.chipText}>
                      {reason.label}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>

              <Pressable onPress={onSkip} style={styles.skipButton}>
                <ThemedText style={[styles.skipText, { color: colors.icon }]}>
                  Skip
                </ThemedText>
              </Pressable>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  card: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 16,
  },
  title: {
    fontSize: 17,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 14,
  },
  skipButton: {
    alignItems: 'center',
    paddingVertical: 16,
    marginTop: 8,
  },
  skipText: {
    fontSize: 16,
    fontWeight: '500',
  },
  thanksContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  thanksText: {
    fontSize: 20,
  },
});
