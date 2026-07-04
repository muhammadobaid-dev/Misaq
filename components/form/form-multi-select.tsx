import { useState } from 'react';
import { Controller, Control, FieldValues, Path } from 'react-hook-form';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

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
  placeholder?: string;
  searchable?: boolean;
};

export function FormMultiSelect<T extends FieldValues>({
  control,
  name,
  label,
  options,
  placeholder = 'Select...',
  searchable = false,
}: Props<T>) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const [modalVisible, setModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  function closeModal() {
    setModalVisible(false);
    setSearchQuery('');
  }

  const filteredOptions = searchable && searchQuery
    ? (options as unknown as Option[]).filter((o) =>
        o.label.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : (options as unknown as Option[]);

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, value }, fieldState: { error } }) => {
        const selected: string[] = value ?? [];
        const selectedLabels = options
          .filter((o) => selected.includes(o.value))
          .map((o) => o.label);

        function toggleValue(val: string) {
          if (selected.includes(val)) {
            onChange(selected.filter((v: string) => v !== val));
          } else {
            onChange([...selected, val]);
          }
        }

        return (
          <View style={styles.container}>
            <ThemedText style={styles.label}>{label}</ThemedText>
            <PressableScale
              hapticStyle="light"
              scaleTo={0.98}
              onPress={() => setModalVisible(true)}
              style={[
                styles.selector,
                {
                  borderColor: error ? colors.error : colors.border,
                  backgroundColor: colors.background,
                },
              ]}
            >
              {selectedLabels.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.chipScroll}
                >
                  {selectedLabels.map((lbl) => (
                    <View
                      key={lbl}
                      style={[styles.chip, { backgroundColor: colors.tint + '1A', borderColor: colors.tint + '33' }]}
                    >
                      <ThemedText style={[styles.chipText, { color: colors.tint }]}>{lbl}</ThemedText>
                    </View>
                  ))}
                </ScrollView>
              ) : (
                <ThemedText style={{ color: colors.icon, fontSize: 16 }}>
                  {placeholder}
                </ThemedText>
              )}
              <ThemedText style={{ color: colors.icon }}>▾</ThemedText>
            </PressableScale>
            {error && (
              <ThemedText style={[styles.error, { color: colors.error }]}>
                {error.message}
              </ThemedText>
            )}

            <Modal
              visible={modalVisible}
              transparent
              animationType="slide"
              onRequestClose={closeModal}
            >
              <View style={styles.modalOverlay}>
                <View
                  style={[
                    styles.modalContent,
                    { backgroundColor: colors.background },
                  ]}
                >
                  <View style={styles.modalHeader}>
                    <ThemedText type="subtitle">{label}</ThemedText>
                    <Pressable
                      style={[styles.doneButton, { backgroundColor: colors.tint }]}
                      onPress={closeModal}
                    >
                      <ThemedText style={[styles.doneButtonText, { color: colors.onAccent }]}>Done</ThemedText>
                    </Pressable>
                  </View>
                  {searchable && (
                    <View style={[styles.searchContainer, { borderBottomColor: colors.border }]}>
                      <TextInput
                        style={[
                          styles.searchInput,
                          {
                            color: colors.text,
                            backgroundColor: colors.cardBackground,
                            borderColor: colors.border,
                          },
                        ]}
                        placeholder="Search..."
                        placeholderTextColor={colors.icon}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        autoFocus
                      />
                    </View>
                  )}
                  <FlatList
                    data={filteredOptions}
                    keyExtractor={(item) => item.value}
                    keyboardShouldPersistTaps="handled"
                    renderItem={({ item }) => {
                      const isSelected = selected.includes(item.value);
                      return (
                        <Pressable
                          style={[
                            styles.option,
                            { borderBottomColor: colors.border },
                            isSelected && {
                              backgroundColor: colors.cardBackground,
                            },
                          ]}
                          onPress={() => toggleValue(item.value)}
                        >
                          <ThemedText style={styles.optionText}>
                            {item.label}
                          </ThemedText>
                          {isSelected && (
                            <ThemedText style={{ color: colors.tint }}>✓</ThemedText>
                          )}
                        </Pressable>
                      );
                    }}
                  />
                </View>
              </View>
            </Modal>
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 50,
  },
  chipScroll: {
    flexGrow: 0,
    marginRight: 8,
  },
  chip: {
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginRight: 6,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  error: {
    fontSize: 12,
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  modalContent: {
    maxHeight: '85%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 40,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    paddingBottom: 8,
  },
  doneButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  doneButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchInput: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    fontSize: 15,
  },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionText: {
    fontSize: 16,
  },
});
