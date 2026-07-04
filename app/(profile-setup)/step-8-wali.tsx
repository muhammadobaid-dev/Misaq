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
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { PressableScale } from '@/components/ui/pressable-scale';
import { StepHeader } from '@/components/profile-setup/step-header';
import { StaggeredFields } from '@/components/profile-setup/staggered-fields';
import { useProfileSetup } from '@/contexts/profile-setup';
import {
  step8Schema,
  type Step8Data,
  WALI_RELATIONSHIP_OPTIONS,
  FAMILY_APPROVAL_OPTIONS,
} from '@/lib/profile-schemas';
import { COUNTRY_CODES, DIAL_CODE_MAP } from '@/lib/country-codes';

function parseWaliPhone(phone: string | null | undefined) {
  if (!phone) return { code: '', number: '' };
  for (const [iso, dial] of Object.entries(DIAL_CODE_MAP)) {
    if (phone.startsWith(dial)) {
      return { code: iso, number: phone.slice(dial.length) };
    }
  }
  return { code: '', number: phone };
}

export default function Step8WaliScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { profileData, saveStep, setCurrentStep, isSaving } = useProfileSetup();

  useEffect(() => {
    setCurrentStep(8);
  }, [setCurrentStep]);

  const parsed = parseWaliPhone(profileData.wali_phone);

  const { control, handleSubmit } = useForm<Step8Data>({
    resolver: zodResolver(step8Schema),
    defaultValues: {
      wali_name: profileData.wali_name ?? '',
      wali_country_code: parsed.code,
      wali_phone_number: parsed.number,
      wali_email: profileData.wali_email ?? '',
      wali_relationship: profileData.wali_relationship ?? '',
      family_approval: profileData.family_approval ?? '',
    },
  });

  async function onSubmit(data: Step8Data) {
    try {
      const dialCode = DIAL_CODE_MAP[data.wali_country_code] ?? '';
      const wali_phone = `${dialCode}${data.wali_phone_number}`;
      await saveStep(8, {
        wali_name: data.wali_name,
        wali_phone,
        wali_email: data.wali_email || null,
        wali_relationship: data.wali_relationship,
        family_approval: data.family_approval,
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
            icon="shield-checkmark-outline"
            title="Your wali"
            subtitle="In Islam, a wali (guardian) is required for the marriage process."
          />

          <StaggeredFields>
          <FormTextInput
            control={control}
            name="wali_name"
            label="Wali's Full Name"
            placeholder="Your wali's name"
            autoComplete="name"
          />

          <FormSelect
            control={control}
            name="wali_country_code"
            label="Country Code"
            options={COUNTRY_CODES}
            placeholder="Select country code..."
            searchable
          />

          <FormTextInput
            control={control}
            name="wali_phone_number"
            label="Wali Phone Number"
            placeholder="3001234567"
            keyboardType="phone-pad"
          />

          <FormTextInput
            control={control}
            name="wali_email"
            label="Wali Email (Optional)"
            placeholder="wali@email.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
          />

          <FormRadioGroup
            control={control}
            name="wali_relationship"
            label="Relationship to you"
            options={WALI_RELATIONSHIP_OPTIONS}
          />

          <FormRadioGroup
            control={control}
            name="family_approval"
            label="Has your family approved you searching?"
            options={FAMILY_APPROVAL_OPTIONS}
          />
          </StaggeredFields>

          <PressableScale hapticStyle="light" scaleTo={0.97}
            style={[
              styles.button,
              { backgroundColor: colors.tint, opacity: isSaving ? 0.6 : 1 },
            ]}
            onPress={handleSubmit(onSubmit)}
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
  heading: { marginBottom: 8 },
  subheading: {
    fontSize: 14,
    opacity: 0.7,
    marginBottom: 24,
    lineHeight: 20,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 16,
  },
  buttonText: { fontSize: 17, fontWeight: '600' },
});
