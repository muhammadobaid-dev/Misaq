import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FormTextInput } from '@/components/form/form-text-input';
import { FormSelect } from '@/components/form/form-select';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import { WALI_RELATIONSHIP_OPTIONS } from '@/lib/profile-schemas';
import {
  createWaliInvite,
  sendWaliInvite,
  resendWaliInvite,
  getWaliForWard,
  getWardWaliFields,
  markNeedsSupport,
  type WaliRecord,
} from '@/lib/wali-service';

// ─── Schema ────────────────────────────────────────────────────────

const waliSetupSchema = z.object({
  name: z.string().min(1, 'Wali name is required'),
  relationship: z.string().min(1, 'Relationship is required'),
  email: z
    .string()
    .min(1, 'Email is required')
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'),
  phone: z.string().optional(),
});

type WaliSetupData = z.infer<typeof waliSetupSchema>;

type ScreenState = 'loading' | 'form' | 'waiting' | 'no-guardian';

// ─── Component ─────────────────────────────────────────────────────

export default function WaliSetupScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const isChangeMode = params.mode === 'change';
  const { user, profile, refreshProfile } = useAuth();

  const [screenState, setScreenState] = useState<ScreenState>('loading');
  const [waliRecord, setWaliRecord] = useState<WaliRecord | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const isFemale = profile?.gender === 'female';

  const { control, handleSubmit, reset } = useForm<WaliSetupData>({
    resolver: zodResolver(waliSetupSchema),
    defaultValues: {
      name: '',
      relationship: '',
      email: '',
      phone: '',
    },
  });

  // On mount: check for existing wali record, or auto-send from step-8 data
  useEffect(() => {
    if (!user?.id) return;

    async function init() {
      // Check if wali already exists (e.g. re-visiting the screen)
      const existing = await getWaliForWard(user!.id);

      // If pending and not needs_support, pre-fill form for editing
      if (existing && existing.status === 'pending' && !existing.needs_support) {
        setWaliRecord(existing);
        setIsEditing(true);
        reset({
          name: existing.name,
          relationship: existing.relationship,
          email: existing.email,
          phone: existing.phone ?? '',
        });
        setScreenState('form');
        return;
      }

      // If confirmed, show waiting screen
      if (existing && existing.status === 'confirmed') {
        setWaliRecord(existing);
        setScreenState('waiting');
        return;
      }

      // declined or needs_support fall through to fresh form

      // For females (not in change mode): check step-8 data and auto-send if complete
      if (isFemale && !isChangeMode) {
        const step8 = await getWardWaliFields(user!.id);
        if (step8?.wali_name && step8?.wali_email && step8?.wali_relationship) {
          try {
            const record = await createWaliInvite(user!.id, {
              name: step8.wali_name,
              relationship: step8.wali_relationship,
              email: step8.wali_email,
              phone: step8.wali_phone ?? undefined,
            }, user!.email ?? undefined);
            await sendWaliInvite(record.id);
            await refreshProfile();
            setWaliRecord(record);
            setScreenState('waiting');
            return;
          } catch {
            // Fall through to form if auto-send fails
          }
        }

        // Pre-fill form with whatever step-8 data exists
        if (step8) {
          reset({
            name: step8.wali_name ?? '',
            relationship: step8.wali_relationship ?? '',
            email: step8.wali_email ?? '',
            phone: step8.wali_phone ?? '',
          });
        }
      }

      setScreenState('form');
    }

    init();
  }, [user?.id, isFemale, isChangeMode, reset, refreshProfile]);

  // Cooldown timer for resend
  useEffect(() => {
    if (resendCooldown <= 0) {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
      return;
    }
    cooldownRef.current = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          if (cooldownRef.current) clearInterval(cooldownRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, [resendCooldown]);

  const handleSendInvite = useCallback(
    async (data: WaliSetupData) => {
      if (!user?.id) return;
      setIsSending(true);
      try {
        const record = await createWaliInvite(user.id, {
          name: data.name,
          relationship: data.relationship,
          email: data.email,
          phone: data.phone,
        }, user.email ?? undefined);
        await sendWaliInvite(record.id);
        await refreshProfile();
        setWaliRecord(record);
        setScreenState('waiting');
      } catch (error: any) {
        Alert.alert('Error', error.message || String(error));
        console.error('Wali setup full error:', error);
      } finally {
        setIsSending(false);
      }
    },
    [user?.id, user?.email, refreshProfile]
  );

  const handleResend = useCallback(async () => {
    if (!waliRecord?.id || resendCooldown > 0) return;
    setIsSending(true);
    try {
      await resendWaliInvite(waliRecord.id);
      setResendCooldown(60);
      Alert.alert('Invite Resent', 'A new invite email has been sent to your wali.');
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'Failed to resend invite.');
    } finally {
      setIsSending(false);
    }
  }, [waliRecord?.id, resendCooldown]);

  const handleNoGuardian = useCallback(() => {
    setScreenState('no-guardian');
  }, []);

  const handleContinueWithoutWali = useCallback(async () => {
    if (!user?.id) return;
    setIsSending(true);
    try {
      await markNeedsSupport(user.id);
      await refreshProfile();
      router.replace('/(tabs)' as any);
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'Something went wrong.');
    } finally {
      setIsSending(false);
    }
  }, [user?.id, refreshProfile, router]);

  const handleContactSupport = useCallback(() => {
    Linking.openURL('mailto:support@zafaf.app?subject=Wali%20Support%20Request');
  }, []);

  const handleSkip = useCallback(async () => {
    // Males can skip — set a dummy "skipped" state by just going to tabs
    // The wali_status stays null, which is fine for males (no gating)
    router.replace('/(tabs)' as any);
  }, [router]);

  const handleContinueToApp = useCallback(async () => {
    await refreshProfile();
    router.replace('/(tabs)' as any);
  }, [refreshProfile, router]);

  // ─── Render States ─────────────────────────────────────────────

  if (screenState === 'loading') {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.centered}>
          <ActivityIndicator size="large" color={colors.tint} />
        </ThemedView>
      </SafeAreaView>
    );
  }

  if (screenState === 'no-guardian') {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.container}>
          <ScrollView contentContainerStyle={styles.content}>
            <ThemedText type="title" style={styles.heading}>
              No Male Guardian?
            </ThemedText>

            <ThemedText style={styles.paragraph}>
              We understand that some sisters — especially reverts and converts — may not have a Muslim male guardian readily available.
            </ThemedText>

            <ThemedText style={styles.paragraph}>
              We are building a network of verified imams who can serve as wali for those who need it. This feature is coming soon InshAllah.
            </ThemedText>

            <ThemedText style={styles.paragraph}>
              In the meantime, you can contact our support team for assistance, or continue using the app. Chat will be available once a guardian is assigned.
            </ThemedText>

            <Pressable
              style={[styles.button, { backgroundColor: colors.tint }]}
              onPress={handleContactSupport}
            >
              <ThemedText style={[styles.buttonText, { color: colors.onAccent }]}>Contact Support</ThemedText>
            </Pressable>

            <Pressable
              style={[styles.outlineButton, { borderColor: colors.tint }]}
              onPress={handleContinueWithoutWali}
              disabled={isSending}
            >
              <ThemedText style={[styles.outlineButtonText, { color: colors.tint }]}>
                {isSending ? 'Please wait...' : 'Continue Without Wali'}
              </ThemedText>
            </Pressable>

            <Pressable style={styles.backLink} onPress={() => setScreenState('form')}>
              <ThemedText style={[styles.linkText, { color: colors.icon }]}>
                Go back
              </ThemedText>
            </Pressable>
          </ScrollView>
        </ThemedView>
      </SafeAreaView>
    );
  }

  if (screenState === 'waiting') {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.centered}>
          <ThemedText style={styles.waitingIcon}>📧</ThemedText>
          <ThemedText type="subtitle" style={styles.waitingTitle}>
            Invite Sent
          </ThemedText>
          <ThemedText style={[styles.waitingMessage, { color: colors.icon }]}>
            We sent an invite to{' '}
            <ThemedText style={{ fontWeight: '600' }}>{waliRecord?.email}</ThemedText>.
            {'\n'}Waiting for your wali to confirm.
          </ThemedText>

          {isFemale && (
            <ThemedText style={[styles.waitingNote, { color: colors.icon }]}>
              Chat will be available once your wali confirms.
            </ThemedText>
          )}

          <Pressable
            style={[
              styles.button,
              { backgroundColor: colors.tint, opacity: resendCooldown > 0 || isSending ? 0.6 : 1 },
            ]}
            onPress={handleResend}
            disabled={resendCooldown > 0 || isSending}
          >
            <ThemedText style={[styles.buttonText, { color: colors.onAccent }]}>
              {resendCooldown > 0
                ? `Resend Invite (${resendCooldown}s)`
                : isSending
                  ? 'Sending...'
                  : 'Resend Invite'}
            </ThemedText>
          </Pressable>

          <Pressable
            style={[styles.outlineButton, { borderColor: colors.tint }]}
            onPress={handleContinueToApp}
          >
            <ThemedText style={[styles.outlineButtonText, { color: colors.tint }]}>
              Continue to App
            </ThemedText>
          </Pressable>
        </ThemedView>
      </SafeAreaView>
    );
  }

  // ─── Form State ────────────────────────────────────────────────

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ThemedView style={styles.container}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.flex}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <ThemedText type="title" style={styles.heading}>
              {isEditing ? 'Edit Wali' : isFemale ? 'Invite Your Wali' : 'Add a Wali (Optional)'}
            </ThemedText>

            <ThemedText style={[styles.subheading, { color: colors.icon }]}>
              {isFemale
                ? 'Islam requires a wali (guardian) for the marriage process. Your wali will be able to monitor conversations and stay involved throughout your journey.'
                : 'Adding a wali is recommended in Islam and gives your profile priority in our matching system.'}
            </ThemedText>

            <FormTextInput
              control={control}
              name="name"
              label="Wali's Full Name"
              placeholder="Your wali's full name"
              autoComplete="name"
            />

            <FormSelect
              control={control}
              name="relationship"
              label="Relationship"
              options={WALI_RELATIONSHIP_OPTIONS}
              placeholder="Select relationship..."
            />

            <FormTextInput
              control={control}
              name="email"
              label="Wali's Email Address"
              placeholder="wali@email.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />

            <FormTextInput
              control={control}
              name="phone"
              label="Wali's Phone (Optional)"
              placeholder="For future use"
              keyboardType="phone-pad"
            />

            <Pressable
              style={[
                styles.button,
                { backgroundColor: colors.tint, opacity: isSending ? 0.6 : 1 },
              ]}
              onPress={handleSubmit(handleSendInvite)}
              disabled={isSending}
            >
              <ThemedText style={[styles.buttonText, { color: colors.onAccent }]}>
                {isSending ? 'Sending...' : 'Send Invite'}
              </ThemedText>
            </Pressable>

            {!isFemale && (
              <Pressable
                style={[styles.outlineButton, { borderColor: colors.border }]}
                onPress={handleSkip}
              >
                <ThemedText style={[styles.outlineButtonText, { color: colors.icon }]}>
                  Skip for Now
                </ThemedText>
              </Pressable>
            )}

            {isFemale && !isChangeMode && (
              <Pressable style={styles.noGuardianLink} onPress={handleNoGuardian}>
                <ThemedText style={[styles.linkText, { color: colors.icon }]}>
                  I don&apos;t have a Muslim male guardian
                </ThemedText>
              </Pressable>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </ThemedView>
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  content: {
    padding: 24,
    paddingBottom: 40,
  },
  heading: {
    marginBottom: 8,
  },
  subheading: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 24,
  },
  paragraph: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 16,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 16,
  },
  buttonText: {
    fontSize: 17,
    fontWeight: '600',
  },
  outlineButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 12,
    borderWidth: 1,
  },
  outlineButtonText: {
    fontSize: 17,
    fontWeight: '600',
  },
  noGuardianLink: {
    marginTop: 24,
    alignItems: 'center',
  },
  backLink: {
    marginTop: 24,
    alignItems: 'center',
  },
  linkText: {
    fontSize: 14,
    textDecorationLine: 'underline',
  },
  waitingIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  waitingTitle: {
    marginBottom: 8,
    textAlign: 'center',
  },
  waitingMessage: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginBottom: 8,
  },
  waitingNote: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 24,
    fontStyle: 'italic',
  },
});
