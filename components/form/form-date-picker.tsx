import { useState } from 'react';
import { Controller, Control, FieldValues, Path } from 'react-hook-form';
import { Platform, StyleSheet, View } from 'react-native';
import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';

import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { formatLocalDate, parseLocalDate } from '@/lib/date-utils';

type Props<T extends FieldValues> = {
  control: Control<T>;
  name: Path<T>;
  label: string;
  minDate?: Date;
  maxDate?: Date;
};

function formatDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function FormDatePicker<T extends FieldValues>({
  control,
  name,
  label,
  minDate,
  maxDate,
}: Props<T>) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const [showPicker, setShowPicker] = useState(false);

  // Default max date: 18 years ago (must be adult)
  const defaultMaxDate = maxDate ?? new Date(
    new Date().getFullYear() - 18,
    new Date().getMonth(),
    new Date().getDate()
  );

  // Default min date: 100 years ago
  const defaultMinDate = minDate ?? new Date(
    new Date().getFullYear() - 100,
    0,
    1
  );

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, value }, fieldState: { error } }) => {
        const dateValue = value ? parseLocalDate(value) : defaultMaxDate;

        function handleChange(event: DateTimePickerEvent, selectedDate?: Date) {
          if (Platform.OS === 'android') {
            setShowPicker(false);
          }
          if (event.type === 'set' && selectedDate) {
            onChange(formatLocalDate(selectedDate));
          }
        }

        return (
          <View style={styles.container}>
            <ThemedText style={styles.label}>{label}</ThemedText>

            {Platform.OS === 'ios' ? (
              <>
                <DateTimePicker
                  value={dateValue}
                  mode="date"
                  display="default"
                  maximumDate={defaultMaxDate}
                  minimumDate={defaultMinDate}
                  onChange={handleChange}
                  themeVariant={colorScheme ?? 'light'}
                />
              </>
            ) : (
              <>
                <PressableScale
                  hapticStyle="light"
                  scaleTo={0.98}
                  onPress={() => setShowPicker(true)}
                  style={[
                    styles.selector,
                    {
                      borderColor: error ? colors.error : colors.border,
                      backgroundColor: colors.background,
                    },
                  ]}
                >
                  <ThemedText
                    style={[
                      styles.selectorText,
                      !value && { color: colors.icon },
                    ]}
                  >
                    {value ? formatDate(value) : 'Select date...'}
                  </ThemedText>
                </PressableScale>
                {showPicker && (
                  <DateTimePicker
                    value={dateValue}
                    mode="date"
                    display="default"
                    maximumDate={defaultMaxDate}
                    minimumDate={defaultMinDate}
                    onChange={handleChange}
                  />
                )}
              </>
            )}
            {error && (
              <ThemedText style={[styles.error, { color: colors.error }]}>
                {error.message}
              </ThemedText>
            )}
          </View>
        );
      }}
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
  selector: {
    borderWidth: 1,
    borderRadius: 14,
    borderCurve: 'continuous',
    padding: 14,
  },
  selectorText: {
    fontSize: 16,
  },
  error: {
    fontSize: 12,
    marginTop: 4,
  },
});
