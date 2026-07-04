import { useState, useEffect } from 'react';
import { Controller, Control, FieldValues, Path } from 'react-hook-form';
import { StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type Props<T extends FieldValues> = {
  control: Control<T>;
  name: Path<T>;
  label: string;
};

function cmToFtIn(cm: number): { feet: number; inches: number } {
  const totalInches = cm / 2.54;
  const feet = Math.floor(totalInches / 12);
  const inches = Math.round(totalInches % 12);
  if (inches === 12) return { feet: feet + 1, inches: 0 };
  return { feet, inches };
}

function ftInToCm(feet: number, inches: number): number {
  return Math.round(feet * 30.48 + inches * 2.54);
}

export function FormHeightPicker<T extends FieldValues>({
  control,
  name,
  label,
}: Props<T>) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, value }, fieldState: { error } }) => {
        const cmValue = value ?? 170;

        return (
          <HeightPickerInner
            cmValue={cmValue}
            onChange={onChange}
            error={error}
            label={label}
            colors={colors}
          />
        );
      }}
    />
  );
}

function HeightPickerInner({
  cmValue,
  onChange,
  error,
  label,
  colors,
}: {
  cmValue: number;
  onChange: (val: number) => void;
  error: any;
  label: string;
  colors: any;
}) {
  const [unit, setUnit] = useState<'ft' | 'cm'>('ft');
  const [feetStr, setFeetStr] = useState('');
  const [inchesStr, setInchesStr] = useState('');
  const [cmStr, setCmStr] = useState('');

  // Sync display values from cmValue
  useEffect(() => {
    if (unit === 'ft') {
      const { feet, inches } = cmToFtIn(cmValue);
      setFeetStr(String(feet));
      setInchesStr(String(inches));
    } else {
      setCmStr(String(cmValue));
    }
  }, [cmValue, unit]);

  function handleFeetChange(text: string) {
    setFeetStr(text);
    const feet = parseInt(text, 10) || 0;
    const inches = parseInt(inchesStr, 10) || 0;
    onChange(ftInToCm(feet, inches));
  }

  function handleInchesChange(text: string) {
    setInchesStr(text);
    const feet = parseInt(feetStr, 10) || 0;
    const inches = parseInt(text, 10) || 0;
    onChange(ftInToCm(feet, Math.min(inches, 11)));
  }

  function handleCmChange(text: string) {
    setCmStr(text);
    const cm = parseInt(text, 10) || 0;
    onChange(cm);
  }

  const { feet: displayFeet, inches: displayInches } = cmToFtIn(cmValue);
  const displayText = unit === 'ft'
    ? `${displayFeet}'${displayInches}″ (${cmValue} cm)`
    : `${cmValue} cm (${displayFeet}'${displayInches}″)`;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <ThemedText style={styles.label}>{label}</ThemedText>
        <ThemedText style={[styles.displayValue, { color: colors.tint }]}>
          {displayText}
        </ThemedText>
      </View>

      <View style={styles.toggleRow}>
        <PressableScale
          hapticStyle="light"
          scaleTo={0.96}
          onPress={() => setUnit('ft')}
          style={[
            styles.toggleButton,
            styles.toggleLeft,
            {
              backgroundColor: unit === 'ft' ? colors.tint : 'transparent',
              borderColor: colors.tint,
            },
          ]}
        >
          <ThemedText
            style={[
              styles.toggleText,
              { color: unit === 'ft' ? colors.onAccent : colors.tint },
            ]}
          >
            ft / in
          </ThemedText>
        </PressableScale>
        <PressableScale
          hapticStyle="light"
          scaleTo={0.96}
          onPress={() => setUnit('cm')}
          style={[
            styles.toggleButton,
            styles.toggleRight,
            {
              backgroundColor: unit === 'cm' ? colors.tint : 'transparent',
              borderColor: colors.tint,
            },
          ]}
        >
          <ThemedText
            style={[
              styles.toggleText,
              { color: unit === 'cm' ? colors.onAccent : colors.tint },
            ]}
          >
            cm
          </ThemedText>
        </PressableScale>
      </View>

      {unit === 'ft' ? (
        <View style={styles.ftInRow}>
          <View style={styles.ftInField}>
            <ThemedText style={[styles.fieldLabel, { color: colors.icon }]}>Feet</ThemedText>
            <TextInput
              style={[
                styles.input,
                {
                  color: colors.text,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                },
              ]}
              value={feetStr}
              onChangeText={handleFeetChange}
              keyboardType="number-pad"
              maxLength={1}
              placeholder="5"
              placeholderTextColor={colors.icon}
            />
          </View>
          <View style={styles.ftInField}>
            <ThemedText style={[styles.fieldLabel, { color: colors.icon }]}>Inches</ThemedText>
            <TextInput
              style={[
                styles.input,
                {
                  color: colors.text,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                },
              ]}
              value={inchesStr}
              onChangeText={handleInchesChange}
              keyboardType="number-pad"
              maxLength={2}
              placeholder="8"
              placeholderTextColor={colors.icon}
            />
          </View>
        </View>
      ) : (
        <TextInput
          style={[
            styles.input,
            {
              color: colors.text,
              borderColor: colors.border,
              backgroundColor: colors.background,
            },
          ]}
          value={cmStr}
          onChangeText={handleCmChange}
          keyboardType="number-pad"
          maxLength={3}
          placeholder="170"
          placeholderTextColor={colors.icon}
        />
      )}

      {error && (
        <ThemedText style={[styles.error, { color: colors.error }]}>
          {error.message}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  displayValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  toggleRow: {
    flexDirection: 'row',
    marginBottom: 12,
    gap: 8,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  toggleLeft: {},
  toggleRight: {},
  toggleText: {
    fontSize: 15,
    fontWeight: '600',
  },
  ftInRow: {
    flexDirection: 'row',
    gap: 12,
  },
  ftInField: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: 12,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    borderCurve: 'continuous',
    padding: 14,
    fontSize: 18,
    textAlign: 'center',
  },
  error: {
    fontSize: 12,
    marginTop: 4,
  },
});
