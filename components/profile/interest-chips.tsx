import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn } from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type InterestChipsProps = {
  items: string[];
  /** Accent colour for the pills. Default colors.tint. */
  tintColor?: string;
  /** If true, the first item renders as a filled "primary" chip with a heart. */
  primaryFirst?: boolean;
  /** Cascade delay base in ms — each chip enters at base + index * 30 ms. */
  delayBase?: number;
};

/**
 * Wrapping row of colourful pill chips. Each chip flexes on press for tactile
 * feedback even though they aren't navigation targets. Optional `primaryFirst`
 * gives the first chip a filled background + heart icon for "top preference"
 * emphasis.
 */
export function InterestChips({
  items,
  tintColor,
  primaryFirst = false,
  delayBase = 0,
}: InterestChipsProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const accent = tintColor ?? colors.tint;

  if (!items || items.length === 0) return null;

  return (
    <View style={styles.container}>
      {items.map((label, i) => {
        const isPrimary = primaryFirst && i === 0;
        return (
          <Animated.View
            key={`${label}-${i}`}
            entering={FadeIn.delay(delayBase + i * 30).duration(200)}
          >
            <PressableScale scaleTo={0.95} hapticStyle="none">
              <View
                style={[
                  styles.chip,
                  isPrimary
                    ? { backgroundColor: accent, borderColor: accent }
                    : {
                        backgroundColor: accent + '15',
                        borderColor: accent + '33',
                      },
                ]}
              >
                {isPrimary && (
                  <Ionicons
                    name="heart"
                    size={12}
                    color={colors.onAccent}
                    style={styles.chipIcon}
                  />
                )}
                <ThemedText
                  style={[
                    styles.chipText,
                    { color: isPrimary ? colors.onAccent : accent },
                  ]}
                >
                  {label}
                </ThemedText>
              </View>
            </PressableScale>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderCurve: 'continuous',
  },
  chipIcon: {
    marginRight: 4,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
  },
});
