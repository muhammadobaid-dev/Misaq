import { useState } from 'react';
import { Controller, Control, FieldValues, Path } from 'react-hook-form';
import {
  FlatList,
  Modal,
  Pressable,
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

export function FormSelect<T extends FieldValues>({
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
        const selectedLabel = options.find((o) => o.value === value)?.label;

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
              <ThemedText
                style={[
                  styles.selectorText,
                  !selectedLabel && { color: colors.icon },
                ]}
              >
                {selectedLabel ?? placeholder}
              </ThemedText>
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
                    renderItem={({ item }) => (
                      <Pressable
                        style={[
                          styles.option,
                          { borderBottomColor: colors.border },
                          item.value === value && {
                            backgroundColor: colors.cardBackground,
                          },
                        ]}
                        onPress={() => {
                          onChange(item.value);
                          if (!searchable) {
                            closeModal();
                          }
                        }}
                      >
                        <ThemedText style={styles.optionText}>
                          {item.label}
                        </ThemedText>
                        {item.value === value && (
                          <ThemedText style={{ color: colors.tint }}>✓</ThemedText>
                        )}
                      </Pressable>
                    )}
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
  },
  selectorText: {
    fontSize: 16,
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
