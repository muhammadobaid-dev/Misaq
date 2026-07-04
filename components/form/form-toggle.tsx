import { Controller, Control, FieldValues, Path } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type Props<T extends FieldValues> = {
  control: Control<T>;
  name: Path<T>;
  label: string;
  trueLabel?: string;
  falseLabel?: string;
};

export function FormToggle<T extends FieldValues>({
  control,
  name,
  label,
  trueLabel = 'Yes',
  falseLabel = 'No',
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
          <View style={styles.row}>
            <PressableScale
              onPress={() => onChange(false)}
              hapticStyle="light"
              scaleTo={0.96}
              style={[
                styles.option,
                {
                  borderColor: value === false ? colors.tint : colors.border,
                  backgroundColor: value === false ? colors.tint : 'transparent',
                },
              ]}
            >
              <ThemedText
                style={[
                  styles.optionText,
                  { color: value === false ? colors.onAccent : colors.text },
                ]}
              >
                {falseLabel}
              </ThemedText>
            </PressableScale>
            <PressableScale
              onPress={() => onChange(true)}
              hapticStyle="light"
              scaleTo={0.96}
              style={[
                styles.option,
                {
                  borderColor: value === true ? colors.tint : colors.border,
                  backgroundColor: value === true ? colors.tint : 'transparent',
                },
              ]}
            >
              <ThemedText
                style={[
                  styles.optionText,
                  { color: value === true ? colors.onAccent : colors.text },
                ]}
              >
                {trueLabel}
              </ThemedText>
            </PressableScale>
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
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  option: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingVertical: 12,
    alignItems: 'center',
  },
  optionText: {
    fontSize: 15,
    fontWeight: '500',
  },
  error: {
    fontSize: 12,
    marginTop: 4,
  },
});
