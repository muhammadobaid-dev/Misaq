import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActionSheetIOS,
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import { supabase } from '@/lib/supabase';
import { pickAndUploadPhoto, takeAndUploadPhoto } from '@/lib/photo-service';
import { formatLocalDate, parseLocalDate } from '@/lib/date-utils';

export default function WaliOnboardingScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { user, waliRecord, refreshProfile, forceSignOut } = useAuth();
  const params = useLocalSearchParams<{ editMode?: string }>();
  const isEditMode = params.editMode === 'true';

  const [name, setName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [phone, setPhone] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [forceShowForm, setForceShowForm] = useState(false);

  // Track original values for re-verification detection
  const originalNameRef = useRef<string>('');
  const originalDobRef = useRef<string>('');
  const originalPhotoRef = useRef<string>('');

  // Load existing wali data — fetch by wali_auth_user_id (matches auth.tsx pattern, reliable with RLS)
  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    async function loadWaliData() {
      console.log('[WaliOnboarding] Loading wali data for user:', user!.id, 'editMode:', isEditMode);

      // Fetch all fields in one query using the same pattern as auth.tsx
      const { data, error } = await supabase
        .from('walis')
        .select('name, photo_url, date_of_birth, phone')
        .eq('wali_auth_user_id', user!.id)
        .eq('status', 'confirmed')
        .maybeSingle();

      console.log('[WaliOnboarding] DB result:', data ? 'found' : 'null', error?.message ?? 'no error');

      if (data) {
        if (data.name) {
          setName(data.name);
          originalNameRef.current = data.name;
        }
        if (data.photo_url) {
          setPhotoUrl(data.photo_url);
          originalPhotoRef.current = data.photo_url;
        }
        if (data.date_of_birth) {
          setDateOfBirth(parseLocalDate(data.date_of_birth));
          originalDobRef.current = data.date_of_birth;
        }
        if (data.phone) setPhone(data.phone);
      } else if (waliRecord) {
        // Fallback to auth context data
        console.log('[WaliOnboarding] Falling back to auth context waliRecord');
        setName(waliRecord.name ?? '');
        setPhotoUrl(waliRecord.photo_url ?? null);
      }

      setLoading(false);
    }

    loadWaliData();
  }, [user, waliRecord, isEditMode]);

  const hasProfile = !!waliRecord?.photo_url;
  const verificationStatus = waliRecord?.wali_verification_status ?? 'unverified';

  // -- Photo picker --

  const handlePickPhoto = useCallback(async () => {
    if (!user) return;

    const pickFromGallery = async () => {
      setUploading(true);
      try {
        const url = await pickAndUploadPhoto(user.id);
        if (!url) return; // user cancelled
        setPhotoUrl(url);
        await supabase.rpc('update_wali_profile', {
          p_user_id: user.id,
          p_photo_url: url,
          p_name: null,
          p_date_of_birth: null,
          p_phone: null,
        });
      } catch (err: any) {
        Alert.alert('Upload Failed', err.message);
      } finally {
        setUploading(false);
      }
    };

    const takePhoto = async () => {
      setUploading(true);
      try {
        const url = await takeAndUploadPhoto(user.id);
        if (!url) return; // user cancelled
        setPhotoUrl(url);
        await supabase.rpc('update_wali_profile', {
          p_user_id: user.id,
          p_photo_url: url,
          p_name: null,
          p_date_of_birth: null,
          p_phone: null,
        });
      } catch (err: any) {
        Alert.alert('Upload Failed', err.message);
      } finally {
        setUploading(false);
      }
    };

    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Cancel', 'Take Photo', 'Choose from Gallery'],
          cancelButtonIndex: 0,
        },
        (buttonIndex) => {
          if (buttonIndex === 1) takePhoto();
          if (buttonIndex === 2) pickFromGallery();
        }
      );
    } else {
      Alert.alert('Add Photo', '', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Take Photo', onPress: takePhoto },
        { text: 'Choose from Gallery', onPress: pickFromGallery },
      ]);
    }
  }, [user]);

  // -- Save profile + go to verification --

  const handleContinue = async () => {
    if (!user) {
      Alert.alert('Error', 'Not signed in. Please sign out and sign in again.');
      return;
    }

    const missing: string[] = [];
    if (!photoUrl) missing.push('Photo');
    if (!name.trim()) missing.push('Full Name');
    if (!dateOfBirth) missing.push('Date of Birth');

    if (missing.length > 0) {
      Alert.alert('Missing Fields', `Please complete the following:\n\n\u2022 ${missing.join('\n\u2022 ')}`);
      return;
    }

    setSaving(true);
    try {
      const formattedDob = dateOfBirth ? formatLocalDate(dateOfBirth) : '';

      if (isEditMode) {
        // Safety check: unverified walis ALWAYS go back to verification
        if (waliRecord?.wali_verification_status !== 'verified') {
          const { error: updateError } = await supabase.rpc('update_wali_profile', {
            p_user_id: user.id,
            p_name: name.trim(),
            p_photo_url: photoUrl,
            p_date_of_birth: formattedDob || null,
            p_phone: null,
            p_verification_status: 'unverified',
          });

          if (updateError) {
            Alert.alert('Error', 'Failed to save changes. Please try again.');
            return;
          }

          await refreshProfile();

          Alert.alert(
            'Profile Updated',
            'You still need to verify your identity before accessing the dashboard.',
            [
              {
                text: 'Verify Now',
                onPress: () => router.replace('/verification?isWali=true' as any),
              },
            ]
          );
          return;
        }

        // Detect identity changes that require re-verification (only for already-verified walis)
        const nameChanged = name.trim() !== originalNameRef.current.trim();
        const dobChanged = formattedDob !== originalDobRef.current;
        const photoChanged = photoUrl !== originalPhotoRef.current;
        const needsReverification = nameChanged || dobChanged || photoChanged;

        console.log('[WaliEdit] Changes detected:', { nameChanged, dobChanged, photoChanged, needsReverification });

        const { data: updated, error: updateError } = await supabase.rpc('update_wali_profile', {
          p_user_id: user.id,
          p_name: name.trim(),
          p_photo_url: photoUrl,
          p_date_of_birth: formattedDob || null,
          p_phone: phone.trim() || null,
          p_verification_status: needsReverification ? 'unverified' : null,
        });

        if (updateError || !updated) {
          Alert.alert('Error', 'Failed to save changes. Please try again.');
          return;
        }

        await refreshProfile();

        if (needsReverification) {
          Alert.alert(
            'Re-verification Required',
            'Since you changed your name, photo, or date of birth, you need to verify your identity again for security.',
            [
              {
                text: 'Verify Now',
                onPress: () => {
                  router.replace('/verification?isWali=true' as any);
                },
              },
            ]
          );
        } else {
          Alert.alert(
            'Profile Updated',
            'Your changes have been saved successfully.',
            [
              {
                text: 'OK',
                onPress: () => {
                  router.replace('/(wali-tabs)/settings' as any);
                },
              },
            ]
          );
        }
        return;
      }

      // Non-edit mode: save and go to verification
      const { data: updated, error: updateError } = await supabase.rpc('update_wali_profile', {
        p_user_id: user.id,
        p_name: name.trim(),
        p_photo_url: photoUrl,
        p_date_of_birth: formattedDob || null,
        p_phone: phone.trim() || null,
      });

      if (updateError || !updated) {
        Alert.alert('Error', 'Failed to save profile. Please try again.');
        return;
      }

      await refreshProfile();
      router.push('/verification?isWali=true' as any);
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: () => forceSignOut() },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.centered}>
          <ActivityIndicator size="large" color={colors.tint} />
        </ThemedView>
      </SafeAreaView>
    );
  }

  // -- State: Pending Review --
  if (verificationStatus === 'pending' && !isEditMode) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.centered}>
          <Ionicons name="time" size={80} color={colors.amber} />
          <ThemedText type="title" style={styles.statusTitle}>Under Review</ThemedText>
          <ThemedText style={[styles.statusMessage, { color: colors.icon }]}>
            {"Your verification is being reviewed. You'll be notified once it's complete, InshAllah."}
          </ThemedText>
          <Pressable style={styles.signOutLink} onPress={handleSignOut}>
            <ThemedText style={[styles.signOutText, { color: colors.icon }]}>Sign Out</ThemedText>
          </Pressable>
        </ThemedView>
      </SafeAreaView>
    );
  }

  // -- State: Rejected --
  if (verificationStatus === 'rejected' && !isEditMode) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.centered}>
          <Ionicons name="close-circle" size={80} color={colors.error} />
          <ThemedText type="title" style={styles.statusTitle}>Verification Failed</ThemedText>
          <ThemedText style={[styles.statusMessage, { color: colors.icon }]}>
            Your identity verification was not successful. Please try again with clearer photos.
          </ThemedText>
          <Pressable
            style={[styles.primaryButton, { backgroundColor: colors.tint }]}
            onPress={() => router.push('/verification?isWali=true' as any)}
          >
            <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Try Again</ThemedText>
          </Pressable>
          <Pressable style={styles.signOutLink} onPress={handleSignOut}>
            <ThemedText style={[styles.signOutText, { color: colors.icon }]}>Sign Out</ThemedText>
          </Pressable>
        </ThemedView>
      </SafeAreaView>
    );
  }

  // -- State: Profile complete but not verified --
  if (hasProfile && verificationStatus === 'unverified' && !forceShowForm && !isEditMode) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.centered}>
          <Ionicons name="shield-checkmark-outline" size={80} color={colors.tint} />
          <ThemedText type="title" style={styles.statusTitle}>Verify Your Identity</ThemedText>
          <ThemedText style={[styles.statusMessage, { color: colors.icon }]}>
            {"Before you can oversee your ward's journey, we need to verify your identity for everyone's safety."}
          </ThemedText>
          <Pressable
            style={[styles.primaryButton, { backgroundColor: colors.tint }]}
            onPress={() => router.push('/verification?isWali=true' as any)}
          >
            <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>Start Verification</ThemedText>
          </Pressable>
          <Pressable style={styles.editProfileLink} onPress={() => setForceShowForm(true)}>
            <ThemedText style={[styles.editProfileText, { color: colors.tint }]}>
              {"\u2190 Edit Profile"}
            </ThemedText>
          </Pressable>
          <Pressable style={styles.signOutLink} onPress={handleSignOut}>
            <ThemedText style={[styles.signOutText, { color: colors.icon }]}>Sign Out</ThemedText>
          </Pressable>
        </ThemedView>
      </SafeAreaView>
    );
  }

  // -- State: Profile incomplete (main form) or edit mode --
  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <ThemedText type="title" style={styles.formTitle}>
            {isEditMode ? 'Edit Profile' : 'Complete Your Profile'}
          </ThemedText>
          <ThemedText style={[styles.formSubtitle, { color: colors.icon }]}>
            {isEditMode
              ? 'Update your profile details below.'
              : "Before you can oversee your ward's journey, we need a few details."}
          </ThemedText>

          {/* Photo */}
          <Pressable style={styles.photoSection} onPress={handlePickPhoto} disabled={uploading}>
            {photoUrl ? (
              <Image source={{ uri: photoUrl }} style={styles.photo} contentFit="cover" />
            ) : (
              <View style={[styles.photoPlaceholder, { borderColor: colors.tint }]}>
                {uploading ? (
                  <ActivityIndicator color={colors.tint} />
                ) : (
                  <>
                    <Ionicons name="camera-outline" size={32} color={colors.tint} />
                    <ThemedText style={[styles.photoLabel, { color: colors.tint }]}>
                      Add Photo *
                    </ThemedText>
                  </>
                )}
              </View>
            )}
            {photoUrl && (
              <ThemedText style={[styles.changePhotoText, { color: colors.tint }]}>
                Change Photo
              </ThemedText>
            )}
          </Pressable>

          {/* Name */}
          <ThemedText style={styles.fieldLabel}>Full Name *</ThemedText>
          <TextInput
            style={[
              styles.input,
              { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
            ]}
            placeholder="Your full name"
            placeholderTextColor={colors.icon}
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
          />

          {/* Date of Birth */}
          <ThemedText style={styles.fieldLabel}>Date of Birth</ThemedText>
          <Pressable
            style={[styles.input, styles.dateInput, { borderColor: colors.border, backgroundColor: colors.background }]}
            onPress={() => setShowDatePicker(true)}
          >
            <ThemedText style={dateOfBirth ? { color: colors.text } : { color: colors.icon }}>
              {dateOfBirth
                ? dateOfBirth.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                : 'Select date of birth'}
            </ThemedText>
          </Pressable>
          {showDatePicker && (
            <DateTimePicker
              value={dateOfBirth ?? new Date(1980, 0, 1)}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              maximumDate={new Date()}
              minimumDate={new Date(1930, 0, 1)}
              onChange={(_, selected) => {
                setShowDatePicker(Platform.OS === 'ios');
                if (selected) setDateOfBirth(selected);
              }}
            />
          )}

          {/* Phone — hidden in edit mode when unverified to prevent bypass */}
          {(!isEditMode || waliRecord?.wali_verification_status === 'verified') && (
            <>
              <ThemedText style={styles.fieldLabel}>Phone Number</ThemedText>
              <TextInput
                style={[
                  styles.input,
                  { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
                ]}
                placeholder="e.g. +44 7700 900000"
                placeholderTextColor={colors.icon}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
              />
            </>
          )}

          {/* Continue / Save Button */}
          <Pressable
            style={[
              styles.primaryButton,
              { backgroundColor: colors.tint, opacity: saving ? 0.6 : 1, marginTop: 24 },
            ]}
            onPress={handleContinue}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <ThemedText style={[styles.primaryButtonText, { color: colors.onAccent }]}>
                {isEditMode ? 'Save Changes' : 'Continue to Verification'}
              </ThemedText>
            )}
          </Pressable>

          {isEditMode && waliRecord?.wali_verification_status === 'verified' ? (
            <Pressable style={styles.signOutLink} onPress={() => router.replace('/(wali-tabs)/settings' as any)}>
              <ThemedText style={[styles.signOutText, { color: colors.icon }]}>Cancel</ThemedText>
            </Pressable>
          ) : (
            <Pressable style={styles.signOutLink} onPress={handleSignOut}>
              <ThemedText style={[styles.signOutText, { color: colors.icon }]}>Sign Out</ThemedText>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  scrollContent: {
    padding: 24,
    paddingBottom: 40,
  },
  // Status screens
  statusTitle: {
    marginTop: 16,
    textAlign: 'center',
  },
  statusMessage: {
    marginTop: 12,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 16,
  },
  // Form
  formTitle: {
    marginBottom: 8,
  },
  formSubtitle: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 24,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 16,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
  },
  dateInput: {
    justifyContent: 'center',
  },
  // Photo
  photoSection: {
    alignItems: 'center',
    marginBottom: 8,
  },
  photo: {
    width: 120,
    height: 120,
    borderRadius: 60,
  },
  photoPlaceholder: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
  },
  changePhotoText: {
    fontSize: 14,
    fontWeight: '500',
    marginTop: 8,
  },
  // Buttons
  primaryButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 32,
    minWidth: 200,
    alignSelf: 'center',
    width: '100%',
  },
  primaryButtonText: {
    fontSize: 17,
    fontWeight: '600',
  },
  editProfileLink: {
    marginTop: 20,
    alignItems: 'center',
  },
  editProfileText: {
    fontSize: 15,
    fontWeight: '500',
  },
  signOutLink: {
    marginTop: 24,
    alignItems: 'center',
  },
  signOutText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
