import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type ProfileSectionCardProps = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  /** Stagger delay in ms — first card 0, second 80, third 160, etc. */
  delay?: number;
  /** Optional accent override (e.g. tint colour). Defaults to colors.tint. */
  accent?: string;
  children: React.ReactNode;
};

/**
 * Branded card wrapping each profile section. Tinted gradient icon hex at
 * top-left, title beside it, content below. Slides up + fades in on mount
 * via the FadeInDown spring entrance — multiple cards stagger when given
 * incrementing delays.
 */
export function ProfileSectionCard({
  icon,
  title,
  delay = 0,
  accent,
  children,
}: ProfileSectionCardProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const accentColor = accent ?? colors.tint;

  return (
    <Animated.View
      entering={FadeInDown.delay(delay).springify().damping(18).stiffness(170)}
      style={[
        styles.card,
        {
          backgroundColor: colors.cardBackground,
          borderColor: colors.border,
        },
      ]}
    >
      <View style={styles.header}>
        <View style={styles.iconCircle}>
          <LinearGradient
            colors={[accentColor + '26', accentColor + '0A']}
            style={StyleSheet.absoluteFill}
          />
          <Ionicons name={icon} size={20} color={accentColor} />
        </View>
        <ThemedText style={styles.title}>{title}</ThemedText>
      </View>
      <View style={styles.content}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 16,
    marginBottom: 14,
    boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 12,
    letterSpacing: 0.1,
  },
  content: {
    marginTop: 12,
  },
});
