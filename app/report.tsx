import React, { useCallback, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import {
  submitReport,
  blockUser,
  REPORT_REASONS,
  type ReportReason,
} from '@/lib/report-service';

export default function ReportScreen() {
  const { reportedUserId, reportedUserName, context, evidenceId } =
    useLocalSearchParams<{
      reportedUserId: string;
      reportedUserName: string;
      context: string;
      evidenceId?: string;
    }>();

  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { user } = useAuth();

  const [selectedReason, setSelectedReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [blocking, setBlocking] = useState(false);

  const name = reportedUserName || 'this user';

  const handleSubmit = useCallback(async () => {
    if (!user?.id || !reportedUserId || !selectedReason) return;
    setSubmitting(true);
    try {
      await submitReport(
        user.id,
        reportedUserId,
        selectedReason,
        description || undefined,
        context === 'chat' ? 'message' : 'profile',
        evidenceId || undefined
      );
      setSubmitted(true);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  }, [user?.id, reportedUserId, selectedReason, description, context, evidenceId]);

  const handleBlock = useCallback(async () => {
    if (!user?.id || !reportedUserId) return;
    setBlocking(true);
    try {
      await blockUser(user.id, reportedUserId);
      Alert.alert('Blocked', `${name} has been blocked.`, [
        { text: 'OK', onPress: () => router.dismiss() },
      ]);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to block user.');
    } finally {
      setBlocking(false);
    }
  }, [user?.id, reportedUserId, name, router]);

  // ─── Success State ──────────────────────────────────────────────

  if (submitted) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <View style={styles.header}>
          <View style={styles.headerSpacer} />
          <ThemedText type="defaultSemiBold" style={styles.headerTitle}>Report</ThemedText>
          <Pressable onPress={() => router.dismiss()} style={styles.headerButton}>
            <Ionicons name="close" size={28} color={colors.text} />
          </Pressable>
        </View>

        <ThemedView style={styles.centered}>
          <Ionicons name="checkmark-circle" size={72} color={colors.success} />
          <ThemedText type="subtitle" style={styles.successTitle}>
            Report Submitted
          </ThemedText>
          <ThemedText style={[styles.successMessage, { color: colors.icon }]}>
            Thank you. Our team will review this report within 24 hours.
          </ThemedText>

          <ThemedText style={[styles.blockPrompt, { color: colors.text }]}>
            Would you also like to block this person?
          </ThemedText>
          <Pressable
            style={[styles.blockButton, { borderColor: colors.error }]}
            onPress={handleBlock}
            disabled={blocking}
          >
            <ThemedText style={[styles.blockButtonText, { color: colors.error }]}>
              {blocking ? 'Blocking...' : `Block ${name}`}
            </ThemedText>
          </Pressable>

          <Pressable style={styles.doneLink} onPress={() => router.dismiss()}>
            <ThemedText style={[styles.doneLinkText, { color: colors.icon }]}>
              No thanks, I'm done
            </ThemedText>
          </Pressable>
        </ThemedView>
      </SafeAreaView>
    );
  }

  // ─── Form State ─────────────────────────────────────────────────

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.dismiss()} style={styles.headerButton}>
          <Ionicons name="close" size={28} color={colors.text} />
        </Pressable>
        <ThemedText type="defaultSemiBold" style={styles.headerTitle}>
          Report {name}
        </ThemedText>
        <View style={styles.headerSpacer} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ThemedText style={[styles.privacyNotice, { color: colors.icon }]}>
          Your report is anonymous. {name} will not know you reported them.
        </ThemedText>

        <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>
          Why are you reporting this person?
        </ThemedText>

        {REPORT_REASONS.map((reason) => (
          <Pressable
            key={reason.value}
            style={[
              styles.reasonRow,
              {
                borderColor:
                  selectedReason === reason.value ? colors.tint : colors.border,
                backgroundColor:
                  selectedReason === reason.value
                    ? colors.tint + '10'
                    : colors.cardBackground,
              },
            ]}
            onPress={() => setSelectedReason(reason.value)}
          >
            <Ionicons
              name={
                selectedReason === reason.value
                  ? 'radio-button-on'
                  : 'radio-button-off'
              }
              size={22}
              color={selectedReason === reason.value ? colors.tint : colors.icon}
            />
            <ThemedText style={styles.reasonText}>{reason.label}</ThemedText>
          </Pressable>
        ))}

        <ThemedText type="defaultSemiBold" style={[styles.sectionTitle, { marginTop: 24 }]}>
          Tell us more (optional)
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
          value={description}
          onChangeText={setDescription}
          placeholder="Any additional details..."
          placeholderTextColor={colors.icon}
          multiline
          maxLength={1000}
          textAlignVertical="top"
        />

        <Pressable
          style={[
            styles.submitButton,
            {
              backgroundColor: colors.tint,
              opacity: !selectedReason || submitting ? 0.5 : 1,
            },
          ]}
          onPress={handleSubmit}
          disabled={!selectedReason || submitting}
        >
          <ThemedText style={[styles.submitButtonText, { color: colors.onAccent }]}>
            {submitting ? 'Submitting...' : 'Submit Report'}
          </ThemedText>
        </Pressable>
      </ScrollView>
      </KeyboardAvoidingView>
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
  privacyNotice: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 24,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  sectionTitle: {
    marginBottom: 12,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
  },
  reasonText: {
    fontSize: 15,
    flex: 1,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    fontSize: 15,
    minHeight: 100,
    lineHeight: 21,
  },
  submitButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 24,
  },
  submitButtonText: {
    fontSize: 17,
    fontWeight: '600',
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
  blockPrompt: {
    marginTop: 32,
    fontSize: 15,
    textAlign: 'center',
  },
  blockButton: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 32,
    marginTop: 12,
  },
  blockButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  doneLink: {
    marginTop: 20,
  },
  doneLinkText: {
    fontSize: 14,
    textDecorationLine: 'underline',
  },
});
