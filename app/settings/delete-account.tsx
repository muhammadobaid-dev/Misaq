import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import { supabase } from '@/lib/supabase';
import {
  scheduleDeletion,
  verifyPassword,
  DELETION_REASONS,
  type DeletionReason,
} from '@/lib/account-deletion-service';
import { sendNotification } from '@/lib/notification-service';

export default function DeleteAccountScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { user, refreshProfile, forceSignOut } = useAuth();

  const [step, setStep] = useState(1);
  const [selectedReason, setSelectedReason] = useState<DeletionReason | null>(null);
  const [otherReason, setOtherReason] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [scheduledDate, setScheduledDate] = useState('');

  const reasonText =
    selectedReason === 'other'
      ? otherReason
      : DELETION_REASONS.find((r) => r.value === selectedReason)?.label ?? '';

  const handleForgotPassword = useCallback(async () => {
    if (!user?.email) {
      Alert.alert('Error', 'No email associated with this account.');
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: 'https://misaq.app/auth/',
    });
    if (error) {
      Alert.alert('Error', error.message);
      return;
    }
    Alert.alert('Reset Email Sent', `Check ${user.email} for a password reset link.`);
  }, [user?.email]);

  const handleConfirmDeletion = useCallback(async () => {
    if (!user?.id || !user?.email || !password) return;
    setSubmitting(true);

    try {
      // 1. Verify password
      const passwordValid = await verifyPassword(user.email, password);
      if (!passwordValid) {
        Alert.alert('Incorrect Password', 'Please enter your correct password.');
        setSubmitting(false);
        return;
      }

      // 2. Schedule deletion
      const deletion = await scheduleDeletion(user.id, reasonText);
      setScheduledDate(
        new Date(deletion.scheduled_for).toLocaleDateString([], {
          month: 'long',
          day: 'numeric',
          year: 'numeric',
        })
      );

      // 3. Send confirmation email via Edge Function
      try {
        await supabase.functions.invoke('process-deletion', {
          body: { userId: user.id, action: 'send-confirmation' },
        });
      } catch {
        // Non-critical — continue even if email fails
      }

      // 4. Notify wali if exists
      try {
        const { data: wali } = await supabase
          .from('walis')
          .select('wali_auth_user_id')
          .eq('ward_user_id', user.id)
          .eq('status', 'confirmed')
          .maybeSingle();

        if (wali?.wali_auth_user_id) {
          await sendNotification(
            wali.wali_auth_user_id,
            'account_warning' as any,
            'Ward Account Deletion',
            'Your ward has scheduled their account for deletion.',
            {}
          );
        }
      } catch {
        // Non-critical
      }

      // Refresh profile so _layout.tsx detects 'deleting' status and redirects
      await refreshProfile();
      setStep(4);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Failed to schedule deletion.');
    } finally {
      setSubmitting(false);
    }
  }, [user?.id, user?.email, password, reasonText, refreshProfile]);

  // ─── Header ─────────────────────────────────────────────────────

  const renderHeader = () => (
    <View style={styles.header}>
      {step > 1 && step < 4 ? (
        <Pressable onPress={() => setStep(step - 1)} style={styles.headerButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
      ) : (
        <View style={styles.headerSpacer} />
      )}
      <ThemedText type="defaultSemiBold" style={styles.headerTitle}>
        Delete Account
      </ThemedText>
      {step < 4 ? (
        <Pressable onPress={() => router.dismiss()} style={styles.headerButton}>
          <Ionicons name="close" size={28} color={colors.text} />
        </Pressable>
      ) : (
        <View style={styles.headerSpacer} />
      )}
    </View>
  );

  // ─── Step 1: Reason ─────────────────────────────────────────────

  if (step === 1) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        {renderHeader()}
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText style={[styles.stepIndicator, { color: colors.icon }]}>
            Step 1 of 4
          </ThemedText>

          <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>
            Why are you deleting your account?
          </ThemedText>

          {DELETION_REASONS.map((reason) => (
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

          {selectedReason === 'other' && (
            <TextInput
              style={[
                styles.textInput,
                {
                  backgroundColor: colors.cardBackground,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
              value={otherReason}
              onChangeText={setOtherReason}
              placeholder="Please tell us your reason..."
              placeholderTextColor={colors.icon}
              multiline
              maxLength={500}
              textAlignVertical="top"
            />
          )}

          <Pressable
            style={[
              styles.primaryButton,
              {
                backgroundColor: colors.tint,
                opacity:
                  !selectedReason || (selectedReason === 'other' && !otherReason.trim())
                    ? 0.5
                    : 1,
              },
            ]}
            onPress={() => setStep(2)}
            disabled={!selectedReason || (selectedReason === 'other' && !otherReason.trim())}
          >
            <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Continue</ThemedText>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ─── Step 2: Warning ────────────────────────────────────────────

  if (step === 2) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        {renderHeader()}
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText style={[styles.stepIndicator, { color: colors.icon }]}>
            Step 2 of 4
          </ThemedText>

          <View style={styles.warningIconContainer}>
            <Ionicons name="alert-circle" size={72} color={colors.error} />
          </View>

          <ThemedText type="subtitle" style={styles.warningTitle}>
            This action cannot be undone
          </ThemedText>

          <ThemedText style={[styles.warningSubtitle, { color: colors.icon }]}>
            After 30 days, all of the following will be permanently deleted:
          </ThemedText>

          <ThemedView
            style={[
              styles.deletionList,
              { backgroundColor: colors.cardBackground, borderColor: colors.border },
            ]}
          >
            {[
              'Your profile and all photos',
              'Your matches and conversations',
              'Your verification documents',
              'Your wali (guardian) connections',
              'All other account data',
            ].map((item) => (
              <View key={item} style={styles.deletionItem}>
                <Ionicons name="close-circle" size={18} color={colors.error} />
                <ThemedText style={styles.deletionItemText}>{item}</ThemedText>
              </View>
            ))}
          </ThemedView>

          <ThemedView
            style={[
              styles.graceNotice,
              { backgroundColor: colors.warningSurface, borderColor: colors.warningBorder },
            ]}
          >
            <Ionicons name="time" size={20} color={colors.warning} />
            <ThemedText style={[styles.graceNoticeText, { color: colors.warning }]}>
              You have 30 days to sign back in and cancel the deletion.
            </ThemedText>
          </ThemedView>

          <Pressable
            style={[styles.primaryButton, { backgroundColor: colors.error }]}
            onPress={() => setStep(3)}
          >
            <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>I Understand, Continue</ThemedText>
          </Pressable>

          <Pressable style={styles.goBackLink} onPress={() => setStep(1)}>
            <ThemedText style={[styles.goBackLinkText, { color: colors.icon }]}>
              Go Back
            </ThemedText>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ─── Step 3: Password Confirmation ──────────────────────────────

  if (step === 3) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        {renderHeader()}
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <ThemedText style={[styles.stepIndicator, { color: colors.icon }]}>
            Step 3 of 4
          </ThemedText>

          <View style={styles.warningIconContainer}>
            <Ionicons name="lock-closed" size={64} color={colors.icon} />
          </View>

          <ThemedText type="subtitle" style={styles.warningTitle}>
            Confirm your identity
          </ThemedText>

          <ThemedText style={[styles.warningSubtitle, { color: colors.icon }]}>
            Enter your password to confirm account deletion.
          </ThemedText>

          <TextInput
            style={[
              styles.passwordInput,
              {
                backgroundColor: colors.cardBackground,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
            value={password}
            onChangeText={setPassword}
            placeholder="Enter your password"
            placeholderTextColor={colors.icon}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Pressable onPress={handleForgotPassword} style={styles.forgotLink}>
            <ThemedText style={[styles.forgotText, { color: colors.tint }]}>
              Forgot Password?
            </ThemedText>
          </Pressable>

          <Pressable
            style={[
              styles.primaryButton,
              {
                backgroundColor: colors.error,
                opacity: !password || submitting ? 0.5 : 1,
              },
            ]}
            onPress={handleConfirmDeletion}
            disabled={!password || submitting}
          >
            {submitting ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Delete My Account</ThemedText>
            )}
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ─── Step 4: Done ───────────────────────────────────────────────

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      {renderHeader()}
      <View style={styles.centered}>
        <Ionicons name="checkmark-circle" size={72} color={colors.success} />

        <ThemedText type="subtitle" style={styles.doneTitle}>
          Account Deletion Scheduled
        </ThemedText>

        <ThemedText style={[styles.doneMessage, { color: colors.icon }]}>
          Your account will be permanently deleted on{' '}
          <ThemedText type="defaultSemiBold">{scheduledDate}</ThemedText>.
        </ThemedText>

        <ThemedText style={[styles.doneNote, { color: colors.icon }]}>
          You can cancel this by signing back in within 30 days.
        </ThemedText>

        <Pressable
          style={[styles.primaryButton, { backgroundColor: colors.tint, width: '100%' }]}
          onPress={() => forceSignOut()}
        >
          <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Sign Out</ThemedText>
        </Pressable>
      </View>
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
  stepIndicator: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 20,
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
    minHeight: 80,
    lineHeight: 21,
    marginTop: 8,
  },
  primaryButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 24,
  },
  primaryButtonText: {
    fontSize: 17,
    fontWeight: '600',
  },
  warningIconContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  warningTitle: {
    textAlign: 'center',
    marginBottom: 8,
  },
  warningSubtitle: {
    textAlign: 'center',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 20,
  },
  deletionList: {
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    gap: 10,
  },
  deletionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deletionItemText: {
    fontSize: 15,
    flex: 1,
  },
  graceNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    marginTop: 16,
  },
  graceNoticeText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  goBackLink: {
    alignItems: 'center',
    marginTop: 16,
  },
  goBackLinkText: {
    fontSize: 14,
    textDecorationLine: 'underline',
  },
  passwordInput: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
  },
  forgotLink: {
    alignSelf: 'center',
    marginTop: 12,
  },
  forgotText: {
    fontSize: 14,
    fontWeight: '500',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  doneTitle: {
    marginTop: 16,
    textAlign: 'center',
  },
  doneMessage: {
    marginTop: 12,
    textAlign: 'center',
    fontSize: 15,
    lineHeight: 22,
  },
  doneNote: {
    marginTop: 8,
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 8,
  },
});
