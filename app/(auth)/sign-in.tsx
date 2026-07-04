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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { AuthTextInput } from '@/components/auth/auth-text-input';
import { AuthPrimaryButton } from '@/components/auth/auth-primary-button';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { supabase } from '@/lib/supabase';

export default function SignInScreen() {
  const router = useRouter();
  const { fromWali } = useLocalSearchParams<{ fromWali?: string }>();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSignIn() {
    let valid = true;
    if (!email) {
      setEmailError('Email is required');
      valid = false;
    }
    if (!password) {
      setPasswordError('Password is required');
      valid = false;
    }
    if (!valid) return;

    setLoading(true);

    // Wali-specific pre-check: verify the email belongs to a confirmed wali — UNCHANGED
    if (fromWali === 'true') {
      const normalizedEmail = email.toLowerCase().trim();

      const { data: waliRecord, error: waliLookupError } = await supabase
        .from('walis')
        .select('id, status, wali_auth_user_id')
        .eq('email', normalizedEmail)
        .in('status', ['confirmed', 'pending'])
        .maybeSingle();

      if (waliLookupError) {
        setLoading(false);
        Alert.alert(
          'Sign In Failed',
          'We could not verify your wali account. Please try again in a moment.'
        );
        return;
      }

      if (!waliRecord) {
        setLoading(false);
        Alert.alert(
          'Not a Wali Account',
          'This email is not associated with a wali account. If you were invited as a wali, tap "Create Wali Account" below. If you have a match account, please use the regular sign-in page.'
        );
        return;
      }
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);

    if (error) {
      Alert.alert('Sign In Failed', error.message);
    }
  }

  async function handleForgotPassword() {
    if (!email) {
      Alert.alert('Enter your email', 'Type your email above first, then tap Forgot Password.');
      return;
    }
    const normalized = email.toLowerCase().trim();
    const { error } = await supabase.auth.resetPasswordForEmail(normalized, {
      redirectTo: 'https://misaq.app/auth/',
    });
    if (error) {
      Alert.alert('Error', error.message);
      return;
    }
    Alert.alert('Reset Email Sent', `Check ${normalized} for a password reset link.`);
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => router.replace('/(auth)/welcome')}
            style={styles.backBtn}
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={26} color={colors.tint} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={FadeInDown.delay(0).springify().damping(18).stiffness(170)}>
            <View style={styles.meemRow}>
              <View style={styles.meemMini}>
                <LinearGradient
                  colors={[colors.tint + '33', colors.tint + '0D']}
                  style={StyleSheet.absoluteFill}
                />
                <ThemedText style={[styles.meemMiniGlyph, { color: colors.tint }]}>م</ThemedText>
              </View>
              <ThemedText style={styles.title}>Welcome back</ThemedText>
            </View>
            <ThemedText style={[styles.subtitle, { color: colors.icon }]}>
              Sign in to continue your journey
            </ThemedText>
          </Animated.View>

          <View style={styles.form}>
            <Animated.View entering={FadeInUp.delay(80).duration(400)}>
              <AuthTextInput
                icon="mail-outline"
                placeholder="Email"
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
                returnKeyType="next"
              />
            </Animated.View>

            <Animated.View entering={FadeInUp.delay(140).duration(400)}>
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
                textContentType="password"
                error={passwordError}
                returnKeyType="go"
                onSubmitEditing={handleSignIn}
              />
            </Animated.View>

            <Animated.View entering={FadeInUp.delay(200).duration(400)} style={styles.forgotWrap}>
              <Pressable onPress={handleForgotPassword} hitSlop={8}>
                <ThemedText style={[styles.forgotText, { color: colors.tint }]}>
                  Forgot password?
                </ThemedText>
              </Pressable>
            </Animated.View>

            <Animated.View entering={FadeInUp.delay(260).duration(400)}>
              <AuthPrimaryButton label="Sign In" loading={loading} onPress={handleSignIn} />
            </Animated.View>
          </View>

          <Animated.View
            entering={FadeInUp.delay(360).duration(400)}
            style={styles.bottomLinkWrap}
          >
            <Pressable
              onPress={() =>
                router.replace(
                  fromWali === 'true' ? '/(auth)/wali-signup' : '/(auth)/sign-up',
                )
              }
            >
              <ThemedText style={[styles.bottomLink, { color: colors.icon }]}>
                Don&apos;t have an account?{' '}
                <ThemedText style={[styles.bottomLinkAccent, { color: colors.tint }]}>
                  {fromWali === 'true' ? 'Sign up as Wali' : 'Create one'}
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
    paddingBottom: 40,
  },
  meemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
  },
  meemMini: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  meemMiniGlyph: {
    fontSize: 22,
    fontWeight: '600',
    lineHeight: 26,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 28,
  },
  form: {
    gap: 14,
  },
  forgotWrap: {
    alignSelf: 'flex-end',
    marginTop: -4,
  },
  forgotText: {
    fontSize: 13,
    fontWeight: '600',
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
