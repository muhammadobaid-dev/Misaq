import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AuthTextInput } from '@/components/auth/auth-text-input';
import { AuthPrimaryButton } from '@/components/auth/auth-primary-button';
import { PasswordStrengthBar } from '@/components/auth/password-strength-bar';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/auth';

type Step = 'email' | 'password';

type WaliInvite = {
  id: string;
  ward_user_id: string;
  name: string;
  relationship: string;
};

type WardInfo = {
  full_name: string | null;
  city: string | null;
};

export default function WaliSignupScreen() {
  const router = useRouter();
  const { refreshProfile } = useAuth();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [, setWaliInvite] = useState<WaliInvite | null>(null);
  const [wardInfo, setWardInfo] = useState<WardInfo | null>(null);

  // -- Step 1: Email Check --

  async function handleEmailCheck() {
    const trimmed = email.toLowerCase().trim();
    if (!trimmed) {
      setEmailError('Email is required');
      return;
    }

    setLoading(true);
    try {
      const { data: waliRecord, error } = await supabase
        .from('walis')
        .select('id, ward_user_id, name, relationship')
        .eq('email', trimmed)
        .eq('status', 'pending')
        .is('wali_auth_user_id', null)
        .maybeSingle();

      if (error) {
        Alert.alert('Error', 'Something went wrong. Please try again.');
        return;
      }

      if (!waliRecord) {
        Alert.alert(
          'No Invitation Found',
          'There is no pending wali invitation for this email. Ask your ward to invite you from their app first.'
        );
        return;
      }

      // Fetch ward profile info
      const { data: ward } = await supabase
        .from('profiles')
        .select('full_name, city')
        .eq('id', waliRecord.ward_user_id)
        .single();

      setWaliInvite(waliRecord);
      setWardInfo(ward ?? { full_name: 'Your Ward', city: null });
      setStep('password');
    } finally {
      setLoading(false);
    }
  }

  // -- Step 2: Create Account --

  async function handleCreateAccount() {
    let valid = true;
    if (!password) {
      setPasswordError('Password is required');
      valid = false;
    } else if (password.length < 6) {
      setPasswordError('Must be at least 6 characters');
      valid = false;
    }
    if (!confirmPassword) {
      setConfirmError('Please confirm your password');
      valid = false;
    } else if (password !== confirmPassword) {
      setConfirmError('Passwords do not match');
      valid = false;
    }
    if (!valid) return;

    setLoading(true);
    try {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email: email.toLowerCase().trim(),
        password,
      });

      if (signUpError) {
        if (signUpError.message.includes('already registered')) {
          Alert.alert(
            'Account Already Exists',
            'You already have a Misaq account with this email. Please sign in to accept the wali invitation.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Sign In', onPress: () => router.push('/(auth)/sign-in?fromWali=true') },
            ]
          );
          return;
        }
        Alert.alert('Sign Up Failed', signUpError.message);
        return;
      }

      const newUserId = signUpData.user?.id;
      if (!newUserId) {
        Alert.alert('Error', 'Account created but could not retrieve user. Please sign in.');
        return;
      }

      // Auto-confirm wali via SECURITY DEFINER function (bypasses RLS)
      const { data: claimed, error: claimError } = await supabase.rpc('claim_wali_invite', {
        wali_email: email.toLowerCase().trim(),
        new_user_id: newUserId,
      });

      if (claimError || !claimed) {
        console.error('Failed to confirm wali:', claimError);
        Alert.alert('Error', 'Failed to confirm wali account. Please try again.');
      }

      if (claimed) {
        // Refresh auth state so isWali is detected
        await refreshProfile();
        // Wait for root layout conditional Stack to re-evaluate
        await new Promise((resolve) => setTimeout(resolve, 200));
        router.replace('/wali-onboarding' as any);
        return;
      }
    } finally {
      setLoading(false);
    }
  }

  // -- Tiny shared shield-checkmark hero header — used by both steps --

  const renderHeader = (title: string, subtitle?: string) => (
    <Animated.View entering={FadeInDown.delay(0).springify().damping(18).stiffness(170)}>
      <View style={styles.headerIconRow}>
        <View style={styles.iconCircle}>
          <LinearGradient
            colors={[colors.tint + '33', colors.tint + '0D']}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name="shield-checkmark" size={20} color={colors.tint} />
        </View>
        <ThemedText style={styles.title}>{title}</ThemedText>
      </View>
      {subtitle ? (
        <ThemedText style={[styles.subtitle, { color: colors.icon }]}>{subtitle}</ThemedText>
      ) : null}
    </Animated.View>
  );

  // -- Step renders --

  const renderEmailStep = () => (
    <>
      {renderHeader('Welcome, Guardian', 'Enter the email address your ward used to invite you')}

      <View style={styles.form}>
        <Animated.View entering={FadeInUp.delay(80).duration(400)}>
          <AuthTextInput
            icon="mail-outline"
            placeholder="Email address"
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              if (emailError) setEmailError(null);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            autoCorrect={false}
            error={emailError}
            returnKeyType="go"
            onSubmitEditing={handleEmailCheck}
          />
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(140).duration(400)}>
          <AuthPrimaryButton label="Continue" loading={loading} onPress={handleEmailCheck} />
        </Animated.View>
      </View>
    </>
  );

  const renderPasswordStep = () => (
    <>
      {renderHeader('Create your account')}

      <Animated.View entering={FadeInUp.delay(60).duration(400)}>
        <ThemedView
          style={[
            styles.wardCard,
            { backgroundColor: colors.cardBackground, borderColor: colors.border },
          ]}
        >
          <ThemedText style={[styles.wardCardLabel, { color: colors.icon }]}>
            {"You've been invited by"}
          </ThemedText>
          <ThemedText type="defaultSemiBold" style={styles.wardName}>
            {wardInfo?.full_name ?? 'Your Ward'}
          </ThemedText>
          {wardInfo?.city && (
            <ThemedText style={[styles.wardCity, { color: colors.icon }]}>
              from {wardInfo.city}
            </ThemedText>
          )}
          <ThemedText style={[styles.wardMessage, { color: colors.icon }]}>
            to be their guardian in the marriage process.
          </ThemedText>
        </ThemedView>
      </Animated.View>

      <Animated.View entering={FadeInUp.delay(120).duration(400)}>
        <ThemedText style={[styles.acceptText, { color: colors.icon }]}>
          By continuing, you accept the role of wali (guardian) for their marriage journey, InshAllah.
        </ThemedText>
      </Animated.View>

      <View style={styles.form}>
        <Animated.View entering={FadeInUp.delay(180).duration(400)}>
          <AuthTextInput
            icon="lock-closed-outline"
            placeholder="Password"
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              if (passwordError) setPasswordError(null);
            }}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            error={passwordError}
            returnKeyType="next"
          />
          <PasswordStrengthBar password={password} />
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(240).duration(400)}>
          <AuthTextInput
            icon="lock-closed-outline"
            placeholder="Confirm Password"
            value={confirmPassword}
            onChangeText={(v) => {
              setConfirmPassword(v);
              if (confirmError) setConfirmError(null);
            }}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="newPassword"
            error={confirmError}
            returnKeyType="go"
            onSubmitEditing={handleCreateAccount}
          />
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(300).duration(400)}>
          <AuthPrimaryButton
            label="Create Account"
            loading={loading}
            onPress={handleCreateAccount}
          />
        </Animated.View>
      </View>
    </>
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View style={styles.headerRow}>
          <Pressable
            style={styles.backBtn}
            hitSlop={8}
            onPress={() => {
              if (step === 'password') {
                setStep('email');
                setPassword('');
                setConfirmPassword('');
                setPasswordError(null);
                setConfirmError(null);
              } else {
                router.replace('/(auth)/welcome');
              }
            }}
          >
            <Ionicons name="chevron-back" size={26} color={colors.tint} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {step === 'email' ? renderEmailStep() : renderPasswordStep()}

          <Animated.View
            entering={FadeInUp.delay(400).duration(400)}
            style={styles.bottomLinkWrap}
          >
            <Pressable onPress={() => router.push('/(auth)/sign-in?fromWali=true')}>
              <ThemedText style={[styles.bottomLink, { color: colors.icon }]}>
                Already have an account?{' '}
                <ThemedText style={[styles.bottomLinkAccent, { color: colors.tint }]}>
                  Sign in
                </ThemedText>
              </ThemedText>
            </Pressable>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerRow: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  backBtn: {
    alignSelf: 'flex-start',
    padding: 4,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingBottom: 60,
  },
  headerIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 24,
  },
  form: {
    gap: 14,
    marginTop: 8,
  },
  // Ward info card — bumped to match the new ProfileSectionCard family
  wardCard: {
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 16,
    marginTop: 8,
    marginBottom: 16,
    alignItems: 'center',
    boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
  },
  wardCardLabel: {
    fontSize: 14,
    marginBottom: 4,
  },
  wardName: {
    fontSize: 20,
    marginBottom: 2,
  },
  wardCity: {
    fontSize: 14,
    marginBottom: 8,
  },
  wardMessage: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  acceptText: {
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 16,
    fontStyle: 'italic',
  },
  bottomLinkWrap: {
    alignItems: 'center',
    marginTop: 32,
  },
  bottomLink: {
    fontSize: 14,
  },
  bottomLinkAccent: {
    fontSize: 14,
    fontWeight: '600',
  },
});
