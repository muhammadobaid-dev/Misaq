import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FormTextInput } from '@/components/form/form-text-input';
import { FormMultiSelect } from '@/components/form/form-multi-select';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { PressableScale } from '@/components/ui/pressable-scale';
import { StepHeader } from '@/components/profile-setup/step-header';
import { StaggeredFields } from '@/components/profile-setup/staggered-fields';
import { useProfileSetup } from '@/contexts/profile-setup';
import {
  step5Schema,
  type Step5Data,
  INTEREST_OPTIONS,
} from '@/lib/profile-schemas';

export default function Step5AboutScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { profileData, saveStep, setCurrentStep, isSaving } = useProfileSetup();

  useEffect(() => {
    setCurrentStep(5);
  }, [setCurrentStep]);

  const { control, handleSubmit, watch, setValue } = useForm<Step5Data>({
    resolver: zodResolver(step5Schema),
    defaultValues: {
      bio: profileData.bio ?? '',
      interests: profileData.interests ?? [],
    },
  });

  const [customInterestText, setCustomInterestText] = useState('');
  const interests = watch('interests');

  // Extract custom interests (prefixed with "custom:")
  const customInterests = interests.filter((i) => i.startsWith('custom:'));
  const showCustomInput = interests.includes('other');

  function addCustomInterest() {
    const trimmed = customInterestText.trim();
    if (!trimmed) return;
    const customValue = `custom:${trimmed}`;
    if (!interests.includes(customValue)) {
      setValue('interests', [...interests, customValue]);
    }
    setCustomInterestText('');
  }

  function removeCustomInterest(value: string) {
    setValue('interests', interests.filter((i) => i !== value));
  }

  async function onNext(data: Step5Data) {
    try {
      // Remove the bare 'other' trigger value before saving
      const cleanedInterests = data.interests.filter((i) => i !== 'other');
      await saveStep(5, { ...data, interests: cleanedInterests });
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
            icon="chatbubble-ellipses-outline"
            title="Tell us about you"
            subtitle="A short bio + things you love. Be yourself."
          />

          <StaggeredFields>
          <FormTextInput
            control={control}
            name="bio"
            label="Bio / About Me"
            placeholder="Tell potential matches about yourself..."
            multiline
            maxLength={500}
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
                  {customInterests.map((ci) => (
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
  container: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: 24, paddingBottom: 40 },
  heading: { marginBottom: 24 },
  customSection: {
    marginBottom: 16,
  },
  customInputRow: {
    flexDirection: 'row',
    gap: 8,
  },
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
  addButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  chip: {
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipText: {
    fontSize: 13,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 16,
  },
  buttonText: { fontSize: 17, fontWeight: '600' },
});
