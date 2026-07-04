import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type ScrollToBottomButtonProps = {
  unread?: number;
  onPress: () => void;
  bottomOffset: number;
};

export function ScrollToBottomButton({ unread = 0, onPress, bottomOffset }: ScrollToBottomButtonProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  return (
    <Animated.View
      entering={FadeIn.duration(180)}
      exiting={FadeOut.duration(140)}
      style={[styles.wrap, { bottom: bottomOffset }]}
      pointerEvents="box-none"
    >
      <PressableScale
        onPress={onPress}
        hapticStyle="light"
        style={[
          styles.btn,
          { backgroundColor: colors.cardBackground, borderColor: colors.border },
        ]}
      >
        <Ionicons name="chevron-down" size={22} color={colors.text} />
        {unread > 0 && (
          <View style={[styles.badge, { backgroundColor: colors.tint }]}>
            <ThemedText style={[styles.badgeText, { color: colors.onAccent }]}>
              {unread > 99 ? '99+' : String(unread)}
            </ThemedText>
          </View>
        )}
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    right: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
