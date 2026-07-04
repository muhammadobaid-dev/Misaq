import { Controller, Control, FieldValues, Path } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type Option = { label: string; value: string };

type Props<T extends FieldValues> = {
  control: Control<T>;
  name: Path<T>;
  label: string;
  options: readonly Option[];
};

export function FormRadioGroup<T extends FieldValues>({
  control,
  name,
  label,
  options,
}: Props<T>) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, value }, fieldState: { error } }) => (
        <View style={styles.container}>
          <ThemedText style={styles.label}>{label}</ThemedText>
          <View style={styles.optionsWrap}>
            {(options as unknown as Option[]).map((opt) => {
              const isSelected = value === opt.value;
              return (
                <PressableScale
                  key={opt.value}
                  onPress={() => onChange(opt.value)}
                  hapticStyle="light"
                  scaleTo={0.94}
                  style={[
                    styles.option,
                    {
                      borderColor: isSelected ? colors.tint : colors.border,
                      backgroundColor: isSelected ? colors.tint : 'transparent',
                    },
                  ]}
                >
                  <ThemedText
                    style={[
                      styles.optionText,
                      { color: isSelected ? colors.onAccent : colors.text },
                    ]}
                  >
                    {opt.label}
                  </ThemedText>
                </PressableScale>
              );
            })}
          </View>
          {error && (
            <ThemedText style={[styles.error, { color: colors.error }]}>
              {error.message}
            </ThemedText>
          )}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 6,
  },
  optionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  option: {
    borderWidth: 1,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  optionText: {
    fontSize: 14,
    fontWeight: '500',
  },
  error: {
    fontSize: 12,
    marginTop: 4,
  },
});
