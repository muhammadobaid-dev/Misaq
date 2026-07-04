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
import { FormSelect } from '@/components/form/form-select';
import { FormRadioGroup } from '@/components/form/form-radio-group';
import { FormToggle } from '@/components/form/form-toggle';
import { FormRangeSlider } from '@/components/form/form-range-slider';
import { FormHeightPicker } from '@/components/form/form-height-picker';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { PressableScale } from '@/components/ui/pressable-scale';
import { StepHeader } from '@/components/profile-setup/step-header';
import { StaggeredFields } from '@/components/profile-setup/staggered-fields';
import { useProfileSetup } from '@/contexts/profile-setup';
import {
  step4Schema,
  type Step4Data,
  MARITAL_STATUS_OPTIONS,
  EDUCATION_OPTIONS,
  SMOKING_OPTIONS,
  RELOCATE_OPTIONS,
} from '@/lib/profile-schemas';

export default function Step4PersonalScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { profileData, saveStep, setCurrentStep, isSaving } = useProfileSetup();

  useEffect(() => {
    setCurrentStep(4);
  }, [setCurrentStep]);

  const { control, handleSubmit, watch } = useForm<Step4Data>({
    resolver: zodResolver(step4Schema),
    defaultValues: {
      height_cm: profileData.height_cm ?? 170,
      marital_status: profileData.marital_status ?? '',
      has_children: profileData.has_children ?? false,
      number_of_children: profileData.number_of_children ?? 0,
      education_level: profileData.education_level ?? '',
      education_other: profileData.education_other ?? '',
      field_of_study: profileData.field_of_study ?? '',
      occupation: profileData.occupation ?? '',
      smoking: profileData.smoking ?? '',
      willing_to_relocate: profileData.willing_to_relocate ?? '',
    },
  });

  const hasChildren = watch('has_children');
  const educationLevel = watch('education_level');

  async function onNext(data: Step4Data) {
    try {
      if (!data.has_children) {
        data.number_of_children = 0;
      }
      await saveStep(4, data);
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
            icon="briefcase-outline"
            title="A little about your life"
            subtitle="Education, work, and a few personal details."
          />

          <StaggeredFields>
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
              {isSaving ? 'Saving...' : 'Next'}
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
