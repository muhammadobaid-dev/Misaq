import { Controller, Control, FieldValues, Path } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';
import Slider from '@react-native-community/slider';

import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type Props<T extends FieldValues> = {
  control: Control<T>;
  name: Path<T>;
  label: string;
  min: number;
  max: number;
  step?: number;
  unit?: string;
};

export function FormRangeSlider<T extends FieldValues>({
  control,
  name,
  label,
  min,
  max,
  step = 1,
  unit = '',
}: Props<T>) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, value }, fieldState: { error } }) => (
        <View style={styles.container}>
          <View style={styles.header}>
            <ThemedText style={styles.label}>{label}</ThemedText>
            <ThemedText style={[styles.value, { color: colors.tint }]}>
              {value ?? min}
              {unit}
            </ThemedText>
          </View>
          <Slider
            style={styles.slider}
            minimumValue={min}
            maximumValue={max}
            step={step}
            value={value ?? min}
            onValueChange={onChange}
            minimumTrackTintColor={colors.tint}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.tint}
          />
          <View style={styles.rangeLabels}>
            <ThemedText style={[styles.rangeText, { color: colors.icon }]}>
              {min}{unit}
            </ThemedText>
            <ThemedText style={[styles.rangeText, { color: colors.icon }]}>
              {max}{unit}
            </ThemedText>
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  value: {
    fontSize: 16,
    fontWeight: '700',
  },
  slider: {
    width: '100%',
    height: 40,
  },
  rangeLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  rangeText: {
    fontSize: 12,
  },
  error: {
    fontSize: 12,
    marginTop: 4,
  },
});
