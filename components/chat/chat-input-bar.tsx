import React, { useEffect } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

type ChatInputBarProps = {
  value: string;
  onChangeText: (s: string) => void;
  onSend: () => void;
  onStartRecording: () => void;
  sending?: boolean;
  disabled?: boolean;
};

export function ChatInputBar({
  value,
  onChangeText,
  onSend,
  onStartRecording,
  sending = false,
  disabled = false,
}: ChatInputBarProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const hasText = value.trim().length > 0;
  const canSend = hasText && !sending && !disabled;

  // Send button animates between empty (disabled-grey) and active (tint).
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withSpring(canSend ? 1 : 0, { damping: 16, stiffness: 240 });
  }, [canSend, progress]);

  const sendBgStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [colors.border, colors.tint],
    ),
    transform: [{ scale: 0.85 + progress.value * 0.15 }],
  }));

  const handleSend = () => {
    if (!canSend) return;
    if (process.env.EXPO_OS === 'ios') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    onSend();
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
      <View
        style={[
          styles.pill,
          { backgroundColor: colors.cardBackground, borderColor: colors.border },
        ]}
      >
        <TextInput
          style={[styles.input, { color: colors.text }]}
          value={value}
          onChangeText={onChangeText}
          placeholder="Type a message…"
          placeholderTextColor={colors.icon}
          multiline
          maxLength={2000}
          returnKeyType="default"
          editable={!disabled}
        />

        <View style={styles.actions}>
          {!hasText && (
            <PressableScale
              onPress={onStartRecording}
              disabled={disabled}
              hapticStyle="light"
              style={styles.micBtn}
            >
              <Ionicons name="mic-outline" size={22} color={colors.tint} />
            </PressableScale>
          )}

          {hasText && (
            <Pressable onPress={handleSend} disabled={!canSend} hitSlop={6}>
              <Animated.View style={[styles.sendBtn, sendBgStyle]}>
                {sending ? (
                  <ActivityIndicator size="small" color={colors.onAccent} />
                ) : (
                  <Ionicons name="arrow-up" size={20} color={colors.onAccent} />
                )}
              </Animated.View>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingLeft: 16,
    paddingRight: 6,
    paddingTop: Platform.OS === 'ios' ? 6 : 2,
    paddingBottom: 6,
    minHeight: 44,
    boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
  },
  input: {
    flex: 1,
    fontSize: 15.5,
    lineHeight: 20,
    maxHeight: 120,
    paddingVertical: Platform.OS === 'ios' ? 6 : 4,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 6,
    marginBottom: Platform.OS === 'ios' ? 0 : 0,
  },
  micBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
