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
import { AuthTextInput } from '@/components/auth/auth-text-input';
import { AuthPrimaryButton } from '@/components/auth/auth-primary-button';
import { PasswordStrengthBar } from '@/components/auth/password-strength-bar';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { supabase } from '@/lib/supabase';

export default function SignUpScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSignUp() {
    let valid = true;
    if (!email) {
      setEmailError('Email is required');
      valid = false;
    }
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
    const { error } = await supabase.auth.signUp({ email, password });
    setLoading(false);

    if (error) {
      Alert.alert('Sign Up Failed', error.message);
    }
    // On success, auth state listener will detect the session
    // and _layout.tsx will redirect to profile setup automatically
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
              <ThemedText style={styles.title}>Create your account</ThemedText>
            </View>
            <ThemedText style={[styles.subtitle, { color: colors.icon }]}>
              Join the covenant, InshAllah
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
                textContentType="newPassword"
                error={passwordError}
                returnKeyType="next"
              />
              <PasswordStrengthBar password={password} />
            </Animated.View>

            <Animated.View entering={FadeInUp.delay(200).duration(400)}>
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
                onSubmitEditing={handleSignUp}
              />
            </Animated.View>

            <Animated.View entering={FadeInUp.delay(260).duration(400)}>
              <AuthPrimaryButton
                label="Create Account"
                loading={loading}
                onPress={handleSignUp}
              />
            </Animated.View>
          </View>

          <Animated.View
            entering={FadeInUp.delay(360).duration(400)}
            style={styles.bottomLinkWrap}
          >
            <Pressable onPress={() => router.replace('/(auth)/sign-in')}>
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
