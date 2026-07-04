import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { submitAppeal, ACTION_LABELS } from '@/lib/warning-service';

export default function AppealScreen() {
  const { warningId, reason, actionTaken, expiresAt } = useLocalSearchParams<{
    warningId: string;
    reason: string;
    actionTaken: string;
    expiresAt?: string;
  }>();

  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();

  const [appealText, setAppealText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const actionLabel = ACTION_LABELS[actionTaken] || actionTaken;

  const handleSubmit = useCallback(async () => {
    if (!warningId || !appealText.trim()) return;
    setSubmitting(true);
    try {
      await submitAppeal(warningId, appealText.trim());
      setSubmitted(true);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to submit appeal.');
    } finally {
      setSubmitting(false);
    }
  }, [warningId, appealText]);

  if (submitted) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.centered}>
          <Ionicons name="checkmark-circle" size={72} color={colors.success} />
          <ThemedText type="subtitle" style={styles.successTitle}>
            Appeal Submitted
          </ThemedText>
          <ThemedText style={[styles.successMessage, { color: colors.icon }]}>
            Your appeal has been submitted. Our team will review it within 48 hours.
          </ThemedText>
          <Pressable
            style={[styles.button, { backgroundColor: colors.tint }]}
            onPress={() => router.dismiss()}
          >
            <ThemedText style={[styles.buttonText, { color: colors.onAccent }]}>Done</ThemedText>
          </Pressable>
        </ThemedView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.dismiss()} style={styles.headerButton}>
          <Ionicons name="close" size={28} color={colors.text} />
        </Pressable>
        <ThemedText type="defaultSemiBold" style={styles.headerTitle}>
          Appeal Decision
        </ThemedText>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ThemedView style={[styles.infoCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <ThemedText type="defaultSemiBold" style={styles.infoLabel}>Reason</ThemedText>
          <ThemedText style={styles.infoValue}>{reason}</ThemedText>

          <ThemedText type="defaultSemiBold" style={[styles.infoLabel, { marginTop: 12 }]}>
            Action Taken
          </ThemedText>
          <ThemedText style={styles.infoValue}>{actionLabel}</ThemedText>

          {expiresAt && (
            <>
              <ThemedText type="defaultSemiBold" style={[styles.infoLabel, { marginTop: 12 }]}>
                Restriction Ends
              </ThemedText>
              <ThemedText style={styles.infoValue}>
                {new Date(expiresAt).toLocaleDateString([], {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </ThemedText>
            </>
          )}
        </ThemedView>

        <ThemedText type="defaultSemiBold" style={[styles.sectionTitle, { marginTop: 24 }]}>
          Your Appeal
        </ThemedText>
        <ThemedText style={[styles.appealHint, { color: colors.icon }]}>
          Explain why you believe this decision should be reconsidered.
        </ThemedText>

        <TextInput
          style={[
            styles.textInput,
            {
              backgroundColor: colors.cardBackground,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
          value={appealText}
          onChangeText={setAppealText}
          placeholder="Write your appeal here..."
          placeholderTextColor={colors.icon}
          multiline
          maxLength={2000}
          textAlignVertical="top"
        />

        <Pressable
          style={[
            styles.button,
            {
              backgroundColor: colors.tint,
              opacity: !appealText.trim() || submitting ? 0.5 : 1,
            },
          ]}
          onPress={handleSubmit}
          disabled={!appealText.trim() || submitting}
        >
          <ThemedText style={[styles.buttonText, { color: colors.onAccent }]}>
            {submitting ? 'Submitting...' : 'Submit Appeal'}
          </ThemedText>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  headerButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerSpacer: {
    width: 40,
  },
  headerTitle: {
    fontSize: 17,
  },
  content: {
    padding: 24,
    paddingBottom: 40,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  successTitle: {
    marginTop: 16,
    textAlign: 'center',
  },
  successMessage: {
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 22,
    fontSize: 15,
  },
  infoCard: {
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
  },
  infoLabel: {
    fontSize: 13,
    opacity: 0.7,
  },
  infoValue: {
    fontSize: 15,
    marginTop: 2,
  },
  sectionTitle: {
    marginBottom: 4,
  },
  appealHint: {
    fontSize: 14,
    marginBottom: 12,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    fontSize: 15,
    minHeight: 120,
    lineHeight: 21,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 24,
  },
  buttonText: {
    fontSize: 17,
    fontWeight: '600',
  },
});
