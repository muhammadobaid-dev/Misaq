import { useState } from 'react';
import {
  ActivityIndicator,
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
import { useRouter } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import { supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function ChangeEmailScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { user } = useAuth();

  const [password, setPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleForgotPassword() {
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
  }

  async function handleChangeEmail() {
    if (!password || !newEmail) {
      Alert.alert('Error', 'Please fill in all fields.');
      return;
    }
    if (!newEmail.includes('@')) {
      Alert.alert('Error', 'Please enter a valid email address.');
      return;
    }
    if (!user?.email) return;

    const normalizedNew = newEmail.toLowerCase().trim();
    if (normalizedNew === user.email.toLowerCase().trim()) {
      Alert.alert('Error', 'New email must be different from current email.');
      return;
    }

    setLoading(true);
    try {
      // Verify current password
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password,
      });

      if (signInError) {
        Alert.alert('Error', 'Current password is incorrect.');
        return;
      }

      // Request email change — Supabase sends confirmation link to new email
      const { error: updateError } = await supabase.auth.updateUser({
        email: normalizedNew,
      });

      if (updateError) {
        Alert.alert('Error', updateError.message);
        return;
      }

      // Signal auth.tsx to start polling for email confirmation
      await AsyncStorage.setItem('email_change_pending', Date.now().toString());

      Alert.alert(
        'Confirmation Sent',
        `We sent a confirmation link to ${normalizedNew}. Tap the link in that email to complete the change. Until then, your current email stays active.`,
        [{ text: 'OK', onPress: () => router.back() }]
      );
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <ThemedView style={styles.container}>
            <ThemedText style={[styles.description, { color: colors.icon }]}>
            Enter your current password to verify, then the new email address. We&apos;ll send a confirmation link to your new email — the change takes effect once you click it.
          </ThemedText>

          <View style={styles.form}>
            <View>
              <ThemedText style={styles.label}>Current Email</ThemedText>
              <ThemedView
                style={[
                  styles.readonly,
                  { borderColor: colors.border, backgroundColor: colors.background },
                ]}
              >
                <ThemedText style={[styles.readonlyText, { color: colors.icon }]}>
                  {user?.email ?? '—'}
                </ThemedText>
              </ThemedView>
            </View>

            <View>
              <ThemedText style={styles.label}>Current Password</ThemedText>
              <TextInput
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
                ]}
                placeholder="Enter current password"
                placeholderTextColor={colors.icon}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Pressable onPress={handleForgotPassword} style={styles.forgotLink}>
                <ThemedText style={[styles.forgotText, { color: colors.tint }]}>
                  Forgot Password?
                </ThemedText>
              </Pressable>
            </View>

            <View>
              <ThemedText style={styles.label}>New Email</ThemedText>
              <TextInput
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
                ]}
                placeholder="Enter new email address"
                placeholderTextColor={colors.icon}
                value={newEmail}
                onChangeText={setNewEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
              />
            </View>

            <Pressable
              style={[
                styles.button,
                { backgroundColor: colors.tint, opacity: loading ? 0.6 : 1 },
              ]}
              onPress={handleChangeEmail}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color={colors.onAccent} />
              ) : (
                <ThemedText style={[styles.buttonText, { color: colors.onAccent }]}>Update Email</ThemedText>
              )}
            </Pressable>
          </View>
        </ThemedView>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  container: {
    flex: 1,
    padding: 24,
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 24,
  },
  form: {
    gap: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
  },
  readonly: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    opacity: 0.7,
  },
  forgotLink: {
    alignSelf: 'flex-end',
    marginTop: 8,
  },
  forgotText: {
    fontSize: 14,
    fontWeight: '500',
  },
  readonlyText: {
    fontSize: 16,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonText: {
    fontSize: 17,
    fontWeight: '600',
  },
});
