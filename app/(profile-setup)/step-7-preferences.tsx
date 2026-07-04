import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { FormRangeSlider } from '@/components/form/form-range-slider';
import { FormRadioGroup } from '@/components/form/form-radio-group';
import { FormSelect } from '@/components/form/form-select';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { PressableScale } from '@/components/ui/pressable-scale';
import { StepHeader } from '@/components/profile-setup/step-header';
import { StaggeredFields } from '@/components/profile-setup/staggered-fields';
import { useProfileSetup } from '@/contexts/profile-setup';
import {
  step7Schema,
  type Step7Data,
  ETHNICITY_OPTIONS,
  SECT_OPTIONS,
  PRACTICING_LEVEL_OPTIONS,
  PREF_LOCATION_OPTIONS,
  COUNTRY_OPTIONS,
} from '@/lib/profile-schemas';

const ANY_OPTION = { label: 'Any', value: 'any' };
const PREF_ETHNICITY_OPTIONS = [ANY_OPTION, ...ETHNICITY_OPTIONS];
const PREF_SECT_OPTIONS = [ANY_OPTION, ...SECT_OPTIONS];

export default function Step7PreferencesScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { profileData, saveStep, setCurrentStep, isSaving } =
    useProfileSetup();

  useEffect(() => {
    setCurrentStep(7);
  }, [setCurrentStep]);

  const { control, handleSubmit, watch } = useForm<Step7Data>({
    resolver: zodResolver(step7Schema),
    defaultValues: {
      pref_age_min: profileData.pref_age_min ?? 18,
      pref_age_max: profileData.pref_age_max ?? 40,
      pref_ethnicities: profileData.pref_ethnicities ?? [],
      pref_sect: profileData.pref_sect ?? '',
      pref_religiousness: profileData.pref_religiousness ?? '',
      pref_location: profileData.pref_location ?? '',
      pref_country: profileData.pref_country ?? '',
      dealbreakers: profileData.dealbreakers ?? '',
      desired_qualities: profileData.desired_qualities ?? '',
    },
  });

  const prefLocation = watch('pref_location');

  const buttonLabel = 'Next';

  async function onNext(data: Step7Data) {
    try {
      await saveStep(7, data);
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
            icon="compass-outline"
            title="What you're looking for"
            subtitle="Help us match you well, InshAllah."
          />

          <StaggeredFields>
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
            options={[ANY_OPTION, ...PRACTICING_LEVEL_OPTIONS]}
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
          </StaggeredFields>

          <PressableScale hapticStyle="light" scaleTo={0.97}
            style={[
              styles.button,
              { backgroundColor: colors.tint, opacity: isSaving ? 0.6 : 1 },
            ]}
            onPress={handleSubmit(onNext)}
            disabled={isSaving}
          >
            <ThemedText style={[styles.buttonText, { color: colors.onAccent }]}>
              {isSaving ? 'Saving...' : buttonLabel}
            </ThemedText>
          </PressableScale>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: 24, paddingBottom: 40 },
  heading: { marginBottom: 24 },
  button: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 16,
  },
  buttonText: { fontSize: 17, fontWeight: '600' },
});
