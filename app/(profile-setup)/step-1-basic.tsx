import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as Location from 'expo-location';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FormTextInput } from '@/components/form/form-text-input';
import { FormDatePicker } from '@/components/form/form-date-picker';
import { FormRadioGroup } from '@/components/form/form-radio-group';
import { FormSelect } from '@/components/form/form-select';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { FormToggle } from '@/components/form/form-toggle';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { PressableScale } from '@/components/ui/pressable-scale';
import { StepHeader } from '@/components/profile-setup/step-header';
import { StaggeredFields } from '@/components/profile-setup/staggered-fields';
import { useProfileSetup } from '@/contexts/profile-setup';
import {
  step1Schema,
  type Step1Data,
  GENDER_OPTIONS,
  ETHNICITY_OPTIONS,
  LANGUAGE_OPTIONS,
  COUNTRY_OPTIONS,
} from '@/lib/profile-schemas';

export default function Step1BasicScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { profileData, saveStep, setGender, setCurrentStep, isSaving } =
    useProfileSetup();

  const [gpsData, setGpsData] = useState<{ country: string | null; lat: number | null; lng: number | null } | null>(null);

  useEffect(() => {
    setCurrentStep(1);
  }, [setCurrentStep]);

  // Silent GPS capture — fire-and-forget, never blocks signup
  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          console.log('[step-1] Location permission denied — proceeding without GPS');
          return;
        }
        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        const { latitude, longitude } = position.coords;
        const [geo] = await Location.reverseGeocodeAsync({ latitude, longitude });
        const countryCode = geo?.isoCountryCode ?? null;
        console.log('[step-1] GPS captured:', countryCode);
        setGpsData({ country: countryCode, lat: latitude, lng: longitude });
      } catch (err) {
        console.log('[step-1] GPS capture failed (non-blocking):', err);
      }
    })();
  }, []);

  const { control, handleSubmit, watch } = useForm<Step1Data>({
    resolver: zodResolver(step1Schema),
    defaultValues: {
      full_name: profileData.full_name ?? '',
      date_of_birth: profileData.date_of_birth ?? '',
      gender: profileData.gender ?? undefined,
      country: profileData.country ?? '',
      city: profileData.city ?? '',
      ethnicity: profileData.ethnicity ?? '',
      ethnicity_other: profileData.ethnicity_other ?? '',
      languages: profileData.languages ?? [],
      nationality: profileData.nationality ?? '',
      is_revert: profileData.is_revert ?? false,
    },
  });

  // Sync gender to context when it changes
  const genderValue = watch('gender');
  useEffect(() => {
    if (genderValue) setGender(genderValue);
  }, [genderValue, setGender]);

  const ethnicityValue = watch('ethnicity');

  async function onNext(data: Step1Data) {
    try {
      await saveStep(1, {
        ...data,
        gps_country: gpsData?.country ?? null,
        gps_lat: gpsData?.lat ?? null,
        gps_lng: gpsData?.lng ?? null,
      });
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'Failed to save. Please try again.');
    }
  }

  return (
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
          <StepHeader
            icon="person-outline"
            title="Let's start with the basics"
            subtitle="Tell us a bit about who you are."
          />

          <StaggeredFields>
          <FormTextInput
            control={control}
            name="full_name"
            label="Full Name"
            placeholder="Your full name"
            autoComplete="name"
          />

          <FormDatePicker control={control} name="date_of_birth" label="Date of Birth" />

          <FormRadioGroup
            control={control}
            name="gender"
            label="Gender"
            options={GENDER_OPTIONS}
          />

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

          {ethnicityValue === 'other' && (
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
            label="Are you a revert/convert?"
            trueLabel="Revert/Convert"
            falseLabel="Born Muslim"
          />
          </StaggeredFields>

          <PressableScale
            hapticStyle="light"
            scaleTo={0.97}
            style={[
              styles.button,
              { backgroundColor: colors.tint, opacity: isSaving ? 0.6 : 1 },
            ]}
            onPress={handleSubmit(onNext)}
            disabled={isSaving}
          >
            <ThemedText style={[styles.buttonText, { color: colors.onAccent }]}>
              {isSaving ? 'Saving...' : 'Next'}
            </ThemedText>
          </PressableScale>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  content: {
    padding: 24,
    paddingBottom: 40,
  },
  heading: {
    marginBottom: 24,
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
});
