import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import {
  getWaliByEmail,
  confirmWali,
  declineWali,
  fetchWardProfile,
  type WaliRecord,
} from '@/lib/wali-service';

type ScreenState = 'loading' | 'confirm' | 'result' | 'error';
type ResultType = 'accepted' | 'declined';

export default function WaliConfirmScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { user, refreshProfile, currentRole, switchRole, forceSignOut } = useAuth();
  const router = useRouter();

  const [screenState, setScreenState] = useState<ScreenState>('loading');
  const [waliRecord, setWaliRecord] = useState<WaliRecord | null>(null);
  const [wardName, setWardName] = useState<string>('');
  const [result, setResult] = useState<ResultType | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const hasNavigated = useRef(false);
  const autoNavTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!user?.email) return;

    async function loadInvite() {
      const record = await getWaliByEmail(user!.email!);
      if (!record) {
        setScreenState('error');
        return;
      }

      setWaliRecord(record);

      const ward = await fetchWardProfile(record.ward_user_id);
      setWardName(ward?.full_name ?? 'Someone');

      setScreenState('confirm');
    }

    loadInvite();
  }, [user?.email]);

  const handleAccept = useCallback(async () => {
    if (!waliRecord || !user?.id) return;
    setIsProcessing(true);
    try {
      await confirmWali(waliRecord.id, user.id);
      setResult('accepted');
      setScreenState('result');
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'Failed to confirm. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  }, [waliRecord, user?.id]);

  const handleDecline = useCallback(async () => {
    if (!waliRecord || !user?.id) return;

    Alert.alert(
      'Decline Invitation',
      `Are you sure you want to decline being ${wardName}'s wali?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Decline',
          style: 'destructive',
          onPress: async () => {
            setIsProcessing(true);
            try {
              await declineWali(waliRecord.id, user!.id);
              setResult('declined');
              setScreenState('result');
            } catch (e: any) {
              Alert.alert('Error', e.message ?? 'Failed to decline.');
            } finally {
              setIsProcessing(false);
            }
          },
        },
      ]
    );
  }, [waliRecord, user?.id, wardName]);

  // ─── Post-accept: Continue button + auto-navigate after 3s ──

  const handleContinue = useCallback(async () => {
    if (hasNavigated.current) return;
    hasNavigated.current = true;
    setNavigating(true);
    if (autoNavTimer.current) clearTimeout(autoNavTimer.current);
    await refreshProfile();
    // Ensure wali role is active so wali-onboarding route is available in _layout.tsx
    if (currentRole !== 'wali') {
      await switchRole();
    }
    // Auth-refresh-before-navigation pattern (from verification.tsx)
    // Small delay to let React flush state and re-render the root layout Stack
    setTimeout(() => {
      router.replace('/wali-onboarding' as any);
    }, 200);
  }, [refreshProfile, router, currentRole, switchRole]);

  // Auto-navigate 3 seconds after accepting
  useEffect(() => {
    if (screenState === 'result' && result === 'accepted') {
      autoNavTimer.current = setTimeout(handleContinue, 3000);
      return () => {
        if (autoNavTimer.current) clearTimeout(autoNavTimer.current);
      };
    }
  }, [screenState, result, handleContinue]);

  // ─── Loading ─────────────────────────────────────────────────

  if (screenState === 'loading') {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.centered}>
          <ActivityIndicator size="large" color={colors.tint} />
          <ThemedText style={[styles.loadingText, { color: colors.icon }]}>
            Loading invitation...
          </ThemedText>
        </ThemedView>
      </SafeAreaView>
    );
  }

  // ─── Error ───────────────────────────────────────────────────

  if (screenState === 'error') {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.centered}>
          <ThemedText type="subtitle" style={styles.errorTitle}>
            No Invitation Found
          </ThemedText>
          <ThemedText style={[styles.errorMessage, { color: colors.icon }]}>
            We couldn&apos;t find a pending wali invitation for your email. Please check with the person who invited you.
          </ThemedText>
        </ThemedView>
      </SafeAreaView>
    );
  }

  // ─── Result ──────────────────────────────────────────────────

  if (screenState === 'result') {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.centered}>
          {result === 'accepted' ? (
            <>
              <ThemedText style={styles.resultIcon}>✅</ThemedText>
              <ThemedText type="subtitle" style={styles.resultTitle}>
                JazakAllahu Khairan
              </ThemedText>
              <ThemedText style={[styles.resultMessage, { color: colors.icon }]}>
                You are now {wardName}&apos;s wali. You will receive updates about their journey InshAllah.
              </ThemedText>

              <Pressable
                style={[
                  styles.continueButton,
                  { backgroundColor: colors.tint, opacity: navigating ? 0.6 : 1 },
                ]}
                onPress={handleContinue}
                disabled={navigating}
              >
                {navigating ? (
                  <ActivityIndicator color={colors.onAccent} />
                ) : (
                  <ThemedText style={[styles.continueButtonText, { color: colors.onAccent }]}>Continue</ThemedText>
                )}
              </Pressable>
            </>
          ) : (
            <>
              <ThemedText style={styles.resultIcon}>📋</ThemedText>
              <ThemedText type="subtitle" style={styles.resultTitle}>
                Invitation Declined
              </ThemedText>
              <ThemedText style={[styles.resultMessage, { color: colors.icon }]}>
                You have declined the wali invitation. {wardName} will be notified.
              </ThemedText>

              <ThemedText style={[styles.doneNote, { color: colors.icon }]}>
                You can close the app or sign out.
              </ThemedText>

              <Pressable
                style={[styles.signOutButton, { borderColor: colors.error }]}
                onPress={() => forceSignOut()}
              >
                <ThemedText style={[styles.signOutButtonText, { color: colors.error }]}>Sign Out</ThemedText>
              </Pressable>
            </>
          )}
        </ThemedView>
      </SafeAreaView>
    );
  }

  // ─── Confirm ─────────────────────────────────────────────────

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ThemedView style={styles.centered}>
        <ThemedText style={[styles.salaam, { color: colors.tint }]}>
          السلام عليكم
        </ThemedText>

        <ThemedText type="subtitle" style={styles.confirmTitle}>
          Wali Invitation
        </ThemedText>

        <ThemedText style={[styles.confirmMessage, { color: colors.icon }]}>
          <ThemedText style={{ fontWeight: '600' }}>{wardName}</ThemedText> has invited you
          to be their wali (guardian) on Misaq.
        </ThemedText>

        <ThemedView style={[styles.infoCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
          <ThemedText style={styles.infoTitle}>What is a Wali?</ThemedText>
          <ThemedText style={[styles.infoText, { color: colors.icon }]}>
            As a wali, you play an important role in the Islamic marriage process. You will be able to oversee {wardName}&apos;s conversations and stay involved in their search for a spouse.
          </ThemedText>
        </ThemedView>

        <Pressable
          style={[
            styles.acceptButton,
            { backgroundColor: colors.tint, opacity: isProcessing ? 0.6 : 1 },
          ]}
          onPress={handleAccept}
          disabled={isProcessing}
        >
          <ThemedText style={[styles.buttonText, { color: colors.onAccent }]}>
            {isProcessing ? 'Processing...' : 'Accept Responsibility'}
          </ThemedText>
        </Pressable>

        <Pressable
          style={[styles.declineButton, { borderColor: colors.border }]}
          onPress={handleDecline}
          disabled={isProcessing}
        >
          <ThemedText style={[styles.declineText, { color: colors.icon }]}>
            Decline
          </ThemedText>
        </Pressable>
      </ThemedView>
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
  },
  errorTitle: {
    marginBottom: 8,
    textAlign: 'center',
  },
  errorMessage: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  salaam: {
    fontSize: 28,
    marginBottom: 16,
  },
  confirmTitle: {
    marginBottom: 8,
    textAlign: 'center',
  },
  confirmMessage: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 24,
  },
  infoCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 32,
    width: '100%',
  },
  infoTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 8,
  },
  infoText: {
    fontSize: 14,
    lineHeight: 20,
  },
  acceptButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    width: '100%',
  },
  buttonText: {
    fontSize: 17,
    fontWeight: '600',
  },
  declineButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    width: '100%',
    marginTop: 12,
    borderWidth: 1,
  },
  declineText: {
    fontSize: 17,
    fontWeight: '600',
  },
  resultIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  resultTitle: {
    marginBottom: 8,
    textAlign: 'center',
  },
  resultMessage: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 24,
  },
  doneNote: {
    fontSize: 13,
    fontStyle: 'italic',
  },
  continueButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    width: '100%',
    marginTop: 24,
  },
  continueButtonText: {
    fontSize: 17,
    fontWeight: '600',
  },
  signOutButton: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    width: '100%',
    marginTop: 16,
    borderWidth: 1.5,
  },
  signOutButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
