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
  createStep3Schema,
  HIJAB_OPTIONS,
  NIQAB_OPTIONS,
  BEARD_OPTIONS,
  THOBE_OPTIONS,
} from '@/lib/profile-schemas';

export default function Step3AppearanceScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { gender, profileData, saveStep, setCurrentStep, isSaving } =
    useProfileSetup();

  useEffect(() => {
    setCurrentStep(3);
  }, [setCurrentStep]);

  const schema = useMemo(
    () => createStep3Schema(gender ?? 'male'),
    [gender]
  );

  const isFemale = gender === 'female';

  const { control, handleSubmit } = useForm({
    resolver: zodResolver(schema),
    defaultValues: isFemale
      ? {
          wears_hijab: profileData.wears_hijab ?? '',
          wears_niqab: profileData.wears_niqab ?? '',
        }
      : {
          beard_style: profileData.beard_style ?? '',
          thobe_wearing: profileData.thobe_wearing ?? '',
        },
  });

  async function onNext(data: Record<string, any>) {
    try {
      await saveStep(3, data);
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
          icon="sparkles-outline"
          title="Your religious appearance"
          subtitle={isFemale ? 'What do you wear in front of non-mahrams?' : 'Tell us about your beard and dress.'}
        />

        {isFemale ? (
          <StaggeredFields>
            <FormRadioGroup
              control={control}
              name="wears_hijab"
              label="Do you wear hijab?"
              options={HIJAB_OPTIONS}
            />
            <FormRadioGroup
              control={control}
              name="wears_niqab"
              label="Do you wear niqab?"
              options={NIQAB_OPTIONS}
            />
          </StaggeredFields>
        ) : (
          <StaggeredFields>
            <FormRadioGroup
              control={control}
              name="beard_style"
              label="Do you keep a beard?"
              options={BEARD_OPTIONS}
            />
            <FormRadioGroup
              control={control}
              name="thobe_wearing"
              label="Do you wear thobe/traditional clothing?"
              options={THOBE_OPTIONS}
            />
          </StaggeredFields>
        )}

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
