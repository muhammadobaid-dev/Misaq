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
import { FormRadioGroup } from '@/components/form/form-radio-group';
import { FormSelect } from '@/components/form/form-select';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { PressableScale } from '@/components/ui/pressable-scale';
import { StepHeader } from '@/components/profile-setup/step-header';
import { StaggeredFields } from '@/components/profile-setup/staggered-fields';
import { useProfileSetup } from '@/contexts/profile-setup';
import {
  step2Schema,
  type Step2Data,
  SECT_OPTIONS,
  PRACTICING_LEVEL_OPTIONS,
  PRAYER_FREQUENCY_OPTIONS,
  QURAN_READING_OPTIONS,
  RAMADAN_FASTING_OPTIONS,
  ISLAMIC_KNOWLEDGE_OPTIONS,
} from '@/lib/profile-schemas';

export default function Step2ReligionScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { profileData, saveStep, setCurrentStep, isSaving } = useProfileSetup();

  useEffect(() => {
    setCurrentStep(2);
  }, [setCurrentStep]);

  const { control, handleSubmit } = useForm<Step2Data>({
    resolver: zodResolver(step2Schema),
    defaultValues: {
      sect: profileData.sect ?? '',
      practicing_level: profileData.practicing_level ?? '',
      prayer_frequency: profileData.prayer_frequency ?? '',
      quran_reading_level: profileData.quran_reading_level ?? '',
      ramadan_fasting: profileData.ramadan_fasting ?? '',
      islamic_knowledge: profileData.islamic_knowledge ?? '',
    },
  });

  async function onNext(data: Step2Data) {
    try {
      await saveStep(2, data);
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
          icon="book-outline"
          title="Your faith matters"
          subtitle="Help us understand your deen."
        />

        <StaggeredFields>
        <FormSelect
          control={control}
          name="sect"
          label="Sect"
          options={SECT_OPTIONS}
          placeholder="Select sect..."
        />

        <FormRadioGroup
          control={control}
          name="practicing_level"
          label="How practicing are you?"
          options={PRACTICING_LEVEL_OPTIONS}
        />

        <FormRadioGroup
          control={control}
          name="prayer_frequency"
          label="Prayer frequency"
          options={PRAYER_FREQUENCY_OPTIONS}
        />

        <FormRadioGroup
          control={control}
          name="quran_reading_level"
          label="Quran reading level"
          options={QURAN_READING_OPTIONS}
        />

        <FormRadioGroup
          control={control}
          name="ramadan_fasting"
          label="Do you fast in Ramadan?"
          options={RAMADAN_FASTING_OPTIONS}
        />

        <FormRadioGroup
          control={control}
          name="islamic_knowledge"
          label="Islamic knowledge seeking"
          options={ISLAMIC_KNOWLEDGE_OPTIONS}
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
