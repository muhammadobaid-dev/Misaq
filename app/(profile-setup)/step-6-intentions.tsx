import { useEffect, useMemo } from 'react';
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
import { FormRadioGroup } from '@/components/form/form-radio-group';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { PressableScale } from '@/components/ui/pressable-scale';
import { StepHeader } from '@/components/profile-setup/step-header';
import { StaggeredFields } from '@/components/profile-setup/staggered-fields';
import { useProfileSetup } from '@/contexts/profile-setup';
import {
  createStep6Schema,
  MARRIAGE_TIMELINE_OPTIONS,
  MALE_POLYGAMY_OPTIONS,
  FEMALE_POLYGAMY_OPTIONS,
  MALE_WIFE_WORKING_OPTIONS,
  FEMALE_WIFE_WORKING_OPTIONS,
  MALE_LIVING_ARRANGEMENT_OPTIONS,
  FEMALE_LIVING_ARRANGEMENT_OPTIONS,
  MARRIAGE_PLANS_FEMALE_OPTIONS,
} from '@/lib/profile-schemas';

export default function Step6IntentionsScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { gender, profileData, saveStep, setCurrentStep, isSaving } =
    useProfileSetup();

  useEffect(() => {
    setCurrentStep(6);
  }, [setCurrentStep]);

  const isFemale = gender === 'female';

  const schema = useMemo(
    () => createStep6Schema(gender ?? 'male'),
    [gender]
  );

  const { control, handleSubmit } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      marriage_timeline: profileData.marriage_timeline ?? '',
      polygamy_view: profileData.polygamy_view ?? '',
      wife_working_view: profileData.wife_working_view ?? '',
      living_arrangement: profileData.living_arrangement ?? '',
      ...(isFemale ? { marriage_plans_female: profileData.marriage_plans_female ?? '' } : {}),
    },
  });

  const polygamyOptions = isFemale
    ? FEMALE_POLYGAMY_OPTIONS
    : MALE_POLYGAMY_OPTIONS;
  const polygamyLabel = isFemale
    ? 'Would you accept polygamy?'
    : 'Views on polygamy';

  async function onNext(data: Record<string, any>) {
    try {
      await saveStep(6, data);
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
          icon="heart-outline"
          title="What does marriage look like for you?"
          subtitle="Your timeline, your values, your vision."
        />

        <StaggeredFields>
        <FormRadioGroup
          control={control}
          name="marriage_timeline"
          label="Marriage timeline"
          options={MARRIAGE_TIMELINE_OPTIONS}
        />

        <FormRadioGroup
          control={control}
          name="polygamy_view"
          label={polygamyLabel}
          options={polygamyOptions}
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
            name="marriage_plans_female"
            label="Plans after marriage?"
            options={MARRIAGE_PLANS_FEMALE_OPTIONS}
          />
        )}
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
