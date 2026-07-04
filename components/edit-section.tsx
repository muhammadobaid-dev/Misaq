import React, { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type EditSectionProps = {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  defaultExpanded?: boolean;
  children: React.ReactNode;
};

export function EditSection({ title, icon, defaultExpanded = false, children }: EditSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultExpanded);
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: withTiming(isOpen ? '90deg' : '0deg', { duration: 200 }) }],
  }));

  return (
    <ThemedView
      style={[
        styles.container,
        { backgroundColor: colors.cardBackground, borderColor: colors.border },
      ]}
    >
      <Pressable
        onPress={() => setIsOpen((v) => !v)}
        style={styles.header}
        hitSlop={8}
      >
        <Ionicons name={icon} size={20} color={colors.tint} />
        <ThemedText type="defaultSemiBold" style={styles.title}>{title}</ThemedText>
        <Animated.View style={chevronStyle}>
          <Ionicons name="chevron-forward" size={18} color={colors.icon} />
        </Animated.View>
      </Pressable>
      {isOpen && <ThemedView style={styles.content}>{children}</ThemedView>}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 10,
  },
  title: {
    flex: 1,
    fontSize: 16,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    backgroundColor: 'transparent',
  },
});
