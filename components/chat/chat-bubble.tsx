import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import type { Message } from '@/lib/chat-service';

// Translucent timestamp on tint bubbles — intentional, theme-independent.
const OWN_META = 'rgba(255,255,255,0.7)';

type ChatBubbleProps = {
  message: Message;
  isOwn: boolean;
  isLastInBurst: boolean;
  animateIn?: boolean;
};

function formatTime(dateStr: string): string {
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ChatBubble({ message, isOwn, isLastInBurst, animateIn = false }: ChatBubbleProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const bubbleBg = isOwn ? colors.tint : colors.cardBackground;
  const textColor = isOwn ? colors.onAccent : colors.text;
  const metaColor = isOwn ? OWN_META : colors.icon;

  // Tail only on the last bubble of a same-sender burst.
  const tailSide = isOwn
    ? { borderBottomRightRadius: isLastInBurst ? 5 : 18 }
    : { borderBottomLeftRadius: isLastInBurst ? 5 : 18 };

  return (
    <View style={[styles.row, isOwn ? styles.rowOwn : styles.rowOther]}>
      <Animated.View
        entering={animateIn ? FadeIn.duration(150) : undefined}
        style={[styles.bubble, tailSide, { backgroundColor: bubbleBg }]}
      >
        <ThemedText style={[styles.text, { color: textColor }]}>
          {message.content}
        </ThemedText>
        {isLastInBurst && (
          <ThemedText style={[styles.time, styles.tnum, { color: metaColor }]}>
            {formatTime(message.created_at)}
          </ThemedText>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    marginVertical: 2,
    flexDirection: 'row',
  },
  rowOwn: { justifyContent: 'flex-end' },
  rowOther: { justifyContent: 'flex-start' },
  bubble: {
    maxWidth: '78%',
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 18,
    borderCurve: 'continuous',
    boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
  },
  text: {
    fontSize: 15.5,
    lineHeight: 21,
  },
  time: {
    fontSize: 11,
    marginTop: 3,
    alignSelf: 'flex-end',
  },
  tnum: {
    fontVariant: ['tabular-nums'],
  },
});
