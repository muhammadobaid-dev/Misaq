import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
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
import { PhotoGrid } from '@/components/profile/photo-grid';
import { EditSection } from '@/components/edit-section';
import { LockedField } from '@/components/locked-field';
import { ReVerificationModal } from '@/components/re-verification-modal';
import { Toast } from '@/components/toast';

import { FormTextInput } from '@/components/form/form-text-input';
import { FormDatePicker } from '@/components/form/form-date-picker';
import { FormSelect } from '@/components/form/form-select';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { FormRadioGroup } from '@/components/form/form-radio-group';
import { FormRangeSlider } from '@/components/form/form-range-slider';
import { FormHeightPicker } from '@/components/form/form-height-picker';
import { FormToggle } from '@/components/form/form-toggle';

import { useAuth } from '@/contexts/auth';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { setVerificationSource } from '@/lib/navigation-state';
import type { Profile, Gender } from '@/types/profile';
import {
  categorizeDirtyFields,
  saveProfileChanges,
  trackPhotoChanges,
} from '@/lib/profile-edit-service';
import {
  GENDER_OPTIONS,
  ETHNICITY_OPTIONS,
  LANGUAGE_OPTIONS,
  COUNTRY_OPTIONS,
  SECT_OPTIONS,
  PRACTICING_LEVEL_OPTIONS,
  PRAYER_FREQUENCY_OPTIONS,
  QURAN_READING_OPTIONS,
  RAMADAN_FASTING_OPTIONS,
  ISLAMIC_KNOWLEDGE_OPTIONS,
  HIJAB_OPTIONS,
  NIQAB_OPTIONS,
  BEARD_OPTIONS,
  THOBE_OPTIONS,
  MARITAL_STATUS_OPTIONS,
  EDUCATION_OPTIONS,
  SMOKING_OPTIONS,
  RELOCATE_OPTIONS,
  INTEREST_OPTIONS,
  MARRIAGE_TIMELINE_OPTIONS,
  MALE_POLYGAMY_OPTIONS,
  FEMALE_POLYGAMY_OPTIONS,
  MALE_WIFE_WORKING_OPTIONS,
  FEMALE_WIFE_WORKING_OPTIONS,
  MALE_LIVING_ARRANGEMENT_OPTIONS,
  FEMALE_LIVING_ARRANGEMENT_OPTIONS,
  MARRIAGE_PLANS_FEMALE_OPTIONS,
  PREF_LOCATION_OPTIONS,
} from '@/lib/profile-schemas';

// ─── Helpers ───────────────────────────────────────────────────────

const ANY_OPTION = { label: 'Any', value: 'any' };
const PREF_ETHNICITY_OPTIONS = [ANY_OPTION, ...ETHNICITY_OPTIONS];
const PREF_SECT_OPTIONS = [ANY_OPTION, ...SECT_OPTIONS];
const PREF_RELIGIOUSNESS_OPTIONS = [ANY_OPTION, ...PRACTICING_LEVEL_OPTIONS];

// ─── Schema ────────────────────────────────────────────────────────

function createEditProfileSchema(gender: Gender) {
  const base = z.object({
    // Cat A
    full_name: z.string().min(1, 'Full name is required'),
    date_of_birth: z.string().min(1, 'Date of birth is required'),
    // Cat C - identity
    gender: z.enum(['male', 'female'], { message: 'Gender is required' }),
    nationality: z.string().min(1, 'Nationality is required'),
    is_revert: z.boolean(),
    // Cat C - location
    country: z.string().min(1, 'Country is required'),
    city: z.string().min(1, 'City is required'),
    // Cat C - basic
    ethnicity: z.string().min(1, 'Ethnicity is required'),
    ethnicity_other: z.string().optional(),
    languages: z.array(z.string()).min(1, 'Select at least one language'),
    // Cat C - religion
    sect: z.string().min(1, 'Required'),
    practicing_level: z.string().min(1, 'Required'),
    prayer_frequency: z.string().min(1, 'Required'),
    quran_reading_level: z.string().min(1, 'Required'),
    ramadan_fasting: z.string().min(1, 'Required'),
    islamic_knowledge: z.string().min(1, 'Required'),
    // Cat C - personal
    height_cm: z.number().min(100, 'Enter a valid height').max(250, 'Enter a valid height'),
    marital_status: z.string().min(1, 'Required'),
    has_children: z.boolean(),
    number_of_children: z.number().min(0),
    education_level: z.string().min(1, 'Required'),
    education_other: z.string().optional(),
    field_of_study: z.string().min(1, 'Required'),
    occupation: z.string().min(1, 'Required'),
    smoking: z.string().min(1, 'Required'),
    willing_to_relocate: z.string().min(1, 'Required'),
    // Cat B - about
    bio: z.string().min(100, 'Please write at least 100 characters').max(500, 'Maximum 500 characters'),
    interests: z.array(z.string()).min(1, 'Select at least one interest'),
    // Cat B - intentions
    marriage_timeline: z.string().min(1, 'Required'),
    polygamy_view: z.string().min(1, 'Required'),
    wife_working_view: z.string().min(1, 'Required'),
    living_arrangement: z.string().min(1, 'Required'),
    // Cat B - preferences
    pref_age_min: z.number().min(18, 'Minimum age is 18').max(80),
    pref_age_max: z.number().min(18).max(80, 'Maximum age is 80'),
    pref_ethnicities: z.array(z.string()).min(1, 'Select at least one preference'),
    pref_sect: z.string().min(1, 'Required'),
    pref_religiousness: z.string().min(1, 'Required'),
    pref_location: z.string().min(1, 'Required'),
    pref_country: z.string().optional(),
    dealbreakers: z.string().min(150, 'Please write at least 150 characters'),
    desired_qualities: z.string().min(150, 'Please write at least 150 characters'),
  });

  if (gender === 'female') {
    return base.extend({
      wears_hijab: z.string().min(1, 'Required'),
      wears_niqab: z.string().min(1, 'Required'),
      marriage_plans_female: z.string().min(1, 'Required'),
    });
  }
  return base.extend({
    beard_style: z.string().min(1, 'Required'),
    thobe_wearing: z.string().min(1, 'Required'),
  });
}

type EditFormValues = z.infer<ReturnType<typeof createEditProfileSchema>>;

function buildDefaultValues(p: Profile, gender: Gender): EditFormValues {
  const base = {
    full_name: p.full_name ?? '',
    date_of_birth: p.date_of_birth ?? '',
    gender: (p.gender ?? 'male') as 'male' | 'female',
    nationality: p.nationality ?? '',
    is_revert: p.is_revert ?? false,
    country: p.country ?? '',
    city: p.city ?? '',
    ethnicity: p.ethnicity ?? '',
    ethnicity_other: p.ethnicity_other ?? '',
    languages: p.languages ?? [],
    sect: p.sect ?? '',
    practicing_level: p.practicing_level ?? '',
    prayer_frequency: p.prayer_frequency ?? '',
    quran_reading_level: p.quran_reading_level ?? '',
    ramadan_fasting: p.ramadan_fasting ?? '',
    islamic_knowledge: p.islamic_knowledge ?? '',
    height_cm: p.height_cm ?? 170,
    marital_status: p.marital_status ?? '',
    has_children: p.has_children ?? false,
    number_of_children: p.number_of_children ?? 0,
    education_level: p.education_level ?? '',
    education_other: p.education_other ?? '',
    field_of_study: p.field_of_study ?? '',
    occupation: p.occupation ?? '',
    smoking: p.smoking ?? '',
    willing_to_relocate: p.willing_to_relocate ?? '',
    bio: p.bio ?? '',
    interests: p.interests ?? [],
    marriage_timeline: p.marriage_timeline ?? '',
    polygamy_view: p.polygamy_view ?? '',
    wife_working_view: p.wife_working_view ?? '',
    living_arrangement: p.living_arrangement ?? '',
    pref_age_min: p.pref_age_min ?? 18,
    pref_age_max: p.pref_age_max ?? 40,
    pref_ethnicities: p.pref_ethnicities ?? [],
    pref_sect: p.pref_sect ?? '',
    pref_religiousness: p.pref_religiousness ?? '',
    pref_location: p.pref_location ?? '',
    pref_country: p.pref_country ?? '',
    dealbreakers: p.dealbreakers ?? '',
    desired_qualities: p.desired_qualities ?? '',
  };

  if (gender === 'female') {
    return {
      ...base,
      wears_hijab: p.wears_hijab ?? '',
      wears_niqab: p.wears_niqab ?? '',
      marriage_plans_female: p.marriage_plans_female ?? '',
    } as EditFormValues;
  }
  return {
    ...base,
    beard_style: p.beard_style ?? '',
    thobe_wearing: p.thobe_wearing ?? '',
  } as EditFormValues;
}

// ─── Component ─────────────────────────────────────────────────────

export default function EditProfileScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { user, profile: authProfile, refreshProfile } = useAuth();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  // Photo state (outside form)
  const [originalPhotoUrls, setOriginalPhotoUrls] = useState<string[]>([]);
  const [currentPhotoUrls, setCurrentPhotoUrls] = useState<string[]>([]);

  // UI state
  const [showReverifyModal, setShowReverifyModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' as const });

  // Custom interests (same pattern as step-5)
  const [customInterestText, setCustomInterestText] = useState('');

  const gender: Gender = (authProfile?.gender as Gender) ?? 'male';
  const isFemale = gender === 'female';

  const schema = useMemo(() => createEditProfileSchema(gender), [gender]);

  const {
    control,
    handleSubmit,
    formState: { dirtyFields, isDirty },
    reset,
    watch,
    setValue,
  } = useForm<EditFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {} as EditFormValues,
  });

  // Watched fields for conditional rendering
  const ethnicity = watch('ethnicity');
  const hasChildren = watch('has_children');
  const educationLevel = watch('education_level');
  const prefLocation = watch('pref_location');
  const interests = watch('interests');

  const showCustomInput = interests?.includes('other');
  const customInterests = (interests ?? []).filter((i: string) => i.startsWith('custom:'));

  const photosChanged = trackPhotoChanges(originalPhotoUrls, currentPhotoUrls);
  const hasChanges = isDirty || photosChanged;

  // ─── Load Profile ──────────────────────────────────────────────

  useEffect(() => {
    if (!user) return;
    supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()
      .then(({ data }) => {
        if (data) {
          const p = data as Profile;
          setProfile(p);
          setOriginalPhotoUrls(p.photo_urls ?? []);
          setCurrentPhotoUrls(p.photo_urls ?? []);
          reset(buildDefaultValues(p, gender));
        }
        setLoading(false);
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // ─── Custom Interests ─────────────────────────────────────────

  function addCustomInterest() {
    const trimmed = customInterestText.trim();
    if (!trimmed) return;
    const customValue = `custom:${trimmed}`;
    if (!interests?.includes(customValue)) {
      setValue('interests', [...(interests ?? []), customValue], { shouldDirty: true });
    }
    setCustomInterestText('');
  }

  function removeCustomInterest(value: string) {
    setValue(
      'interests',
      (interests ?? []).filter((i: string) => i !== value),
      { shouldDirty: true },
    );
  }

  // ─── Save Logic ───────────────────────────────────────────────

  function handleSave() {
    handleSubmit(
      async (formData) => {
        const categories = categorizeDirtyFields(dirtyFields as Record<string, boolean>);

        if (photosChanged) {
          categories.hasA = true;
        }

        if (categories.hasA) {
          setShowReverifyModal(true);
          return;
        }

        await performSave(formData, categories);
      },
      (errors) => {
        // Surface validation errors to user
        const firstError = Object.values(errors)[0];
        const message = firstError?.message ?? 'Please check all required fields are filled in.';
        Alert.alert('Validation Error', String(message));
      }
    )();
  }

  async function performSave(
    formData: EditFormValues,
    categories: ReturnType<typeof categorizeDirtyFields>,
  ) {
    setSaving(true);
    try {
      // Build partial update from dirty fields only
      const changedData: Record<string, unknown> = {};
      const allDirtyKeys = [...categories.aFields, ...categories.bFields, ...categories.cFields];
      for (const key of allDirtyKeys) {
        changedData[key] = (formData as Record<string, unknown>)[key];
      }

      // Clean interests: remove bare 'other' trigger
      if (changedData.interests) {
        changedData.interests = (changedData.interests as string[]).filter(
          (i) => i !== 'other',
        );
      }

      // If children toggled off, reset count
      if (changedData.has_children === false) {
        changedData.number_of_children = 0;
      }

      const result = await saveProfileChanges(
        user!.id,
        changedData as Partial<Profile>,
        categories,
      );

      if (!result.success) {
        Alert.alert('Error', result.error ?? 'Failed to save changes.');
        return;
      }

      if (result.requiresReverification) {
        // Navigate to verification — the screen will set verification_status='unverified' on mount
        await setVerificationSource('edit-profile');
        router.push('/verification' as any);
        return;
      }

      await refreshProfile();

      if (result.matchesInvalidated) {
        setToast({
          visible: true,
          message: 'Profile updated. Your matches will now reflect these changes.',
          type: 'info',
        });
      } else {
        setToast({ visible: true, message: 'Profile updated successfully!', type: 'success' });
      }

      setOriginalPhotoUrls(currentPhotoUrls);
      reset(formData);
    } catch (err: any) {
      Alert.alert('Error', err.message ?? 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  }

  function handleReverifyConfirm() {
    setShowReverifyModal(false);
    handleSubmit(
      async (formData) => {
        const categories = categorizeDirtyFields(dirtyFields as Record<string, boolean>);
        if (photosChanged) categories.hasA = true;
        await performSave(formData, categories);
      },
      (errors) => {
        const firstError = Object.values(errors)[0];
        const message = firstError?.message ?? 'Please check all required fields are filled in.';
        Alert.alert('Validation Error', String(message));
      }
    )();
  }

  // ─── Loading / Error ──────────────────────────────────────────

  if (loading) {
    return (
      <ThemedView style={styles.centered}>
        <ActivityIndicator size="large" color={colors.tint} />
      </ThemedView>
    );
  }

  if (!profile || !user) {
    return (
      <ThemedView style={styles.centered}>
        <ThemedText>Unable to load profile.</ThemedText>
      </ThemedView>
    );
  }

  // ─── Render ───────────────────────────────────────────────────

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* ── Section 1: Photos ─────────────────────────── */}
          <EditSection title="Photos" icon="camera-outline" defaultExpanded>
            <PhotoGrid
              photoUrls={currentPhotoUrls}
              onPhotosChange={(urls) => setCurrentPhotoUrls(urls)}
              userId={user.id}
              isVerified={authProfile?.verification_status === 'verified'}
            />
            {photosChanged && (
              <ThemedText style={[styles.hint, { color: colors.tint }]}>
                Photo changes will require re-verification
              </ThemedText>
            )}
          </EditSection>

          {/* ── Section 2: Personal Information ───────────── */}
          <EditSection title="Personal Information" icon="person-outline">
            <FormTextInput
              control={control}
              name="full_name"
              label="Full Name"
              placeholder="Your full name"
            />

            <FormDatePicker control={control} name="date_of_birth" label="Date of Birth" />

            <FormRadioGroup control={control} name="gender" label="Gender" options={GENDER_OPTIONS} />

            <FormSelect
              control={control}
              name="country"
              label="Country of Residence"
              options={COUNTRY_OPTIONS}
              placeholder="Select country..."
              searchable
            />

            <FormTextInput
              control={control}
              name="city"
              label="City"
              placeholder="Your city"
            />

            <FormSelect
              control={control}
              name="ethnicity"
              label="Ethnicity"
              options={ETHNICITY_OPTIONS}
              placeholder="Select ethnicity..."
              searchable
            />

            {ethnicity === 'other' && (
              <FormTextInput
                control={control}
                name="ethnicity_other"
                label="Please specify your ethnicity"
                placeholder="Your ethnicity"
              />
            )}

            <FormMultiSelect
              control={control}
              name="languages"
              label="Languages Spoken"
              options={LANGUAGE_OPTIONS}
              placeholder="Select languages..."
              searchable
            />

            <FormSelect
              control={control}
              name="nationality"
              label="Nationality"
              options={COUNTRY_OPTIONS}
              placeholder="Select nationality..."
              searchable
            />

            <FormToggle
              control={control}
              name="is_revert"
              label="Born Muslim or Revert?"
              trueLabel="Revert"
              falseLabel="Born Muslim"
            />
          </EditSection>

          {/* ── Section 3: About Me ──────────────────────── */}
          <EditSection title="About Me" icon="chatbubble-ellipses-outline">
            <FormTextInput
              control={control}
              name="bio"
              label="Bio / About Me"
              placeholder="Tell potential matches about yourself..."
              multiline
              maxLength={500}
              showCharCount
            />

            <FormMultiSelect
              control={control}
              name="interests"
              label="Interests & Hobbies"
              options={INTEREST_OPTIONS}
              placeholder="Select your interests..."
            />

            {showCustomInput && (
              <View style={styles.customSection}>
                <View style={styles.customInputRow}>
                  <TextInput
                    style={[
                      styles.customInput,
                      {
                        color: colors.text,
                        borderColor: colors.border,
                        backgroundColor: colors.background,
                      },
                    ]}
                    placeholder="Type a custom interest..."
                    placeholderTextColor={colors.icon}
                    value={customInterestText}
                    onChangeText={setCustomInterestText}
                    onSubmitEditing={addCustomInterest}
                    returnKeyType="done"
                  />
                  <Pressable
                    style={[styles.addButton, { backgroundColor: colors.tint }]}
                    onPress={addCustomInterest}
                  >
                    <ThemedText style={[styles.addButtonText, { color: colors.onAccent }]}>Add</ThemedText>
                  </Pressable>
                </View>
                {customInterests.length > 0 && (
                  <View style={styles.chipRow}>
                    {customInterests.map((ci: string) => (
                      <Pressable
                        key={ci}
                        style={[styles.chip, { backgroundColor: colors.cardBackground }]}
                        onPress={() => removeCustomInterest(ci)}
                      >
                        <ThemedText style={styles.chipText}>
                          {ci.replace('custom:', '')} ✕
                        </ThemedText>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            )}
          </EditSection>

          {/* ── Section 4: Deen & Religious Info ──────────── */}
          <EditSection title="Deen & Religious Info" icon="moon-outline">
            <FormSelect
              control={control}
              name="sect"
              label="Sect"
              options={SECT_OPTIONS}
              placeholder="Select..."
            />

            <FormRadioGroup
              control={control}
              name="practicing_level"
              label="Practicing Level"
              options={PRACTICING_LEVEL_OPTIONS}
            />

            <FormRadioGroup
              control={control}
              name="prayer_frequency"
              label="Prayer Frequency"
              options={PRAYER_FREQUENCY_OPTIONS}
            />

            <FormRadioGroup
              control={control}
              name="quran_reading_level"
              label="Quran Reading Level"
              options={QURAN_READING_OPTIONS}
            />

            <FormRadioGroup
              control={control}
              name="ramadan_fasting"
              label="Ramadan Fasting"
              options={RAMADAN_FASTING_OPTIONS}
            />

            <FormRadioGroup
              control={control}
              name="islamic_knowledge"
              label="Islamic Knowledge Seeking"
              options={ISLAMIC_KNOWLEDGE_OPTIONS}
            />

            {isFemale ? (
              <>
                <FormRadioGroup
                  control={control}
                  name={'wears_hijab' as any}
                  label="Hijab Status"
                  options={HIJAB_OPTIONS}
                />
                <FormRadioGroup
                  control={control}
                  name={'wears_niqab' as any}
                  label="Niqab"
                  options={NIQAB_OPTIONS}
                />
              </>
            ) : (
              <>
                <FormRadioGroup
                  control={control}
                  name={'beard_style' as any}
                  label="Beard Style"
                  options={BEARD_OPTIONS}
                />
                <FormRadioGroup
                  control={control}
                  name={'thobe_wearing' as any}
                  label="Thobe / Traditional Clothing"
                  options={THOBE_OPTIONS}
                />
              </>
            )}
          </EditSection>

          {/* ── Section 5: Personal Details ───────────────── */}
          <EditSection title="Personal Details" icon="body-outline">
            <FormHeightPicker
              control={control}
              name="height_cm"
              label="Height"
            />

            <FormRadioGroup
              control={control}
              name="marital_status"
              label="Marital Status"
              options={MARITAL_STATUS_OPTIONS}
            />

            <FormToggle
              control={control}
              name="has_children"
              label="Do you have children?"
            />

            {hasChildren && (
              <FormRangeSlider
                control={control}
                name="number_of_children"
                label="How many children?"
                min={1}
                max={10}
              />
            )}

            <FormSelect
              control={control}
              name="education_level"
              label="Education Level"
              options={EDUCATION_OPTIONS}
              placeholder="Select education..."
            />

            {educationLevel === 'other' && (
              <FormTextInput
                control={control}
                name="education_other"
                label="Please specify your education"
                placeholder="Your education level"
              />
            )}

            <FormTextInput
              control={control}
              name="field_of_study"
              label="Field of Study"
              placeholder="e.g. Computer Science, Islamic Studies"
            />

            <FormTextInput
              control={control}
              name="occupation"
              label="Occupation / Job Title"
              placeholder="e.g. Software Engineer, Teacher"
            />

            <FormRadioGroup
              control={control}
              name="smoking"
              label="Smoking"
              options={SMOKING_OPTIONS}
            />

            <FormRadioGroup
              control={control}
              name="willing_to_relocate"
              label="Willing to relocate?"
              options={RELOCATE_OPTIONS}
            />
          </EditSection>

          {/* ── Section 6: Marriage Intentions ────────────── */}
          <EditSection title="Marriage Intentions" icon="heart-outline">
            <FormRadioGroup
              control={control}
              name="marriage_timeline"
              label="Marriage timeline"
              options={MARRIAGE_TIMELINE_OPTIONS}
            />

            <FormRadioGroup
              control={control}
              name="polygamy_view"
              label={isFemale ? 'Would you accept polygamy?' : 'Views on polygamy'}
              options={isFemale ? FEMALE_POLYGAMY_OPTIONS : MALE_POLYGAMY_OPTIONS}
            />

            <FormRadioGroup
              control={control}
              name="wife_working_view"
              label={isFemale ? 'Will you work after marriage?' : 'Will wife work after marriage?'}
              options={isFemale ? FEMALE_WIFE_WORKING_OPTIONS : MALE_WIFE_WORKING_OPTIONS}
            />

            <FormRadioGroup
              control={control}
              name="living_arrangement"
              label={isFemale ? 'Would you live with in-laws?' : 'Living arrangement after marriage?'}
              options={isFemale ? FEMALE_LIVING_ARRANGEMENT_OPTIONS : MALE_LIVING_ARRANGEMENT_OPTIONS}
            />

            {isFemale && (
              <FormRadioGroup
                control={control}
                name={'marriage_plans_female' as any}
                label="Plans after marriage?"
                options={MARRIAGE_PLANS_FEMALE_OPTIONS}
              />
            )}
          </EditSection>

          {/* ── Section 7: What You're Looking For ────────── */}
          <EditSection title="What You're Looking For" icon="search-outline">
            <FormRangeSlider
              control={control}
              name="pref_age_min"
              label="Minimum Age"
              min={18}
              max={70}
            />

            <FormRangeSlider
              control={control}
              name="pref_age_max"
              label="Maximum Age"
              min={18}
              max={70}
            />

            <FormMultiSelect
              control={control}
              name="pref_ethnicities"
              label="Preferred Ethnicity"
              options={PREF_ETHNICITY_OPTIONS}
              placeholder="Select preferences..."
              searchable
            />

            <FormSelect
              control={control}
              name="pref_sect"
              label="Preferred Sect"
              options={PREF_SECT_OPTIONS}
              placeholder="Select..."
            />

            <FormRadioGroup
              control={control}
              name="pref_religiousness"
              label="Preferred Religiousness"
              options={PREF_RELIGIOUSNESS_OPTIONS}
            />

            <FormRadioGroup
              control={control}
              name="pref_location"
              label="Preferred Location"
              options={PREF_LOCATION_OPTIONS}
            />

            {prefLocation === 'specific_country' && (
              <FormSelect
                control={control}
                name="pref_country"
                label="Select Country"
                options={COUNTRY_OPTIONS}
                placeholder="Select country..."
                searchable
              />
            )}

            <FormTextInput
              control={control}
              name="dealbreakers"
              label="Dealbreakers"
              placeholder="What are your dealbreakers? (minimum 150 characters)"
              multiline
              maxLength={500}
              showCharCount
            />

            <FormTextInput
              control={control}
              name="desired_qualities"
              label="Qualities you want in a spouse"
              placeholder="What qualities matter most to you? (minimum 150 characters)"
              multiline
              maxLength={500}
              showCharCount
            />
          </EditSection>

          {/* ── Section 8: Wali Information ───────────────── */}
          {isFemale && profile.wali_name && (
            <EditSection title="Wali Information" icon="people-outline">
              <LockedField
                label="Wali Name"
                value={profile.wali_name ?? '—'}
                alertMessage="Wali information is managed through the wali system and cannot be edited directly here."
              />
              <LockedField
                label="Relationship"
                value={profile.wali_relationship ?? '—'}
                alertMessage="Wali information is managed through the wali system and cannot be edited directly here."
              />
              <LockedField
                label="Family Approval"
                value={profile.family_approval ?? '—'}
                alertMessage="Wali information is managed through the wali system and cannot be edited directly here."
              />
              <Pressable
                style={[styles.waliButton, { borderColor: colors.border }]}
                onPress={() => Alert.alert('Coming Soon', 'Wali update feature is coming in a future update InshAllah.')}
              >
                <ThemedText style={[styles.waliButtonText, { color: colors.icon }]}>
                  Update Wali (Coming Soon)
                </ThemedText>
              </Pressable>
            </EditSection>
          )}

          {/* ── Save Button ──────────────────────────────── */}
          <Pressable
            style={[
              styles.saveButton,
              {
                backgroundColor: hasChanges ? colors.tint : colors.border,
                opacity: saving ? 0.6 : 1,
              },
            ]}
            onPress={handleSave}
            disabled={!hasChanges || saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <ThemedText style={[styles.saveButtonText, { color: colors.onAccent }]}>Save Changes</ThemedText>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <ReVerificationModal
        visible={showReverifyModal}
        onCancel={() => setShowReverifyModal(false)}
        onConfirm={handleReverifyConfirm}
      />

      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onDismiss={() => setToast((prev) => ({ ...prev, visible: false }))}
      />
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  hint: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: '500',
  },
  // Custom interests (same as step-5)
  customSection: { marginBottom: 16 },
  customInputRow: { flexDirection: 'row', gap: 8 },
  customInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
  },
  addButton: {
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  addButtonText: { fontSize: 15, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontSize: 13 },
  // Wali
  waliButton: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    opacity: 0.5,
  },
  waliButtonText: { fontSize: 15, fontWeight: '600' },
  // Save
  saveButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  saveButtonText: { fontSize: 17, fontWeight: '600' },
});
