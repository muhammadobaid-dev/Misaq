import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, View } from 'react-native';
import { useAudioPlayer, AudioPlayer } from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { getSignedAudioUrl } from '@/lib/voice-message-service';

type VoiceMessageBubbleProps = {
  audioPath: string;
  durationSeconds: number;
  isOwn: boolean;
  colors: {
    tint: string;
    text: string;
    cardBackground: string;
    icon: string;
    [key: string]: string;
  };
  timestamp: string;
};

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds) % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function VoiceMessageBubble({
  audioPath,
  durationSeconds,
  isOwn,
  colors,
  timestamp,
}: VoiceMessageBubbleProps) {
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const progressAnim = useRef(new Animated.Value(0)).current;
  const playerRef = useRef<AudioPlayer | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Create player once we have a URL
  const player = useAudioPlayer(audioUrl ?? undefined);

  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  // Track playback progress
  useEffect(() => {
    if (playing && player) {
      intervalRef.current = setInterval(() => {
        if (player.currentTime != null && player.duration && player.duration > 0) {
          const prog = player.currentTime / player.duration;
          setProgress(prog);
          setCurrentTime(player.currentTime);
          progressAnim.setValue(prog);

          // Auto-stop at end
          if (prog >= 0.99) {
            setPlaying(false);
            setProgress(0);
            setCurrentTime(0);
            progressAnim.setValue(0);
          }
        }
      }, 200);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [playing, player]);

  const handlePlayPause = async () => {
    // First play: fetch signed URL
    if (!audioUrl) {
      setLoading(true);
      try {
        const url = await getSignedAudioUrl(audioPath);
        setAudioUrl(url);
        setLoading(false);
        // Player will auto-load once audioUrl is set; play on next tick
        setTimeout(() => {
          playerRef.current?.play();
          setPlaying(true);
        }, 300);
        return;
      } catch (e) {
        setLoading(false);
        console.error('Failed to get audio URL:', e);
        return;
      }
    }

    if (playing) {
      player.pause();
      setPlaying(false);
    } else {
      // If at the end, seek to start
      if (progress >= 0.99) {
        player.seekTo(0);
        setProgress(0);
        setCurrentTime(0);
        progressAnim.setValue(0);
      }
      player.play();
      setPlaying(true);
    }
  };

  const bubbleBg = isOwn ? colors.tint : colors.cardBackground;
  const textColor = isOwn ? colors.onAccent : colors.text;
  const iconColor = isOwn ? colors.onAccent : colors.tint;
  const trackBg = isOwn ? 'rgba(255,255,255,0.3)' : colors.icon + '30';
  const fillBg = isOwn ? colors.onAccent : colors.tint;
  const timeColor = isOwn ? 'rgba(255,255,255,0.7)' : colors.icon;

  const displayTime = playing
    ? formatDuration(currentTime)
    : formatDuration(durationSeconds);

  return (
    <View
      style={[
        styles.bubble,
        isOwn ? styles.bubbleOwn : styles.bubbleOther,
        { backgroundColor: bubbleBg },
      ]}
    >
      <View style={styles.row}>
        {/* Play/Pause button */}
        <Pressable onPress={handlePlayPause} style={styles.playButton}>
          {loading ? (
            <ActivityIndicator size="small" color={iconColor} />
          ) : (
            <Ionicons
              name={playing ? 'pause' : 'play'}
              size={22}
              color={iconColor}
            />
          )}
        </Pressable>

        {/* Progress bar + duration */}
        <View style={styles.progressSection}>
          <View style={[styles.track, { backgroundColor: trackBg }]}>
            <Animated.View
              style={[
                styles.fill,
                {
                  backgroundColor: fillBg,
                  width: progressAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', '100%'],
                  }),
                },
              ]}
            />
          </View>
          <ThemedText style={[styles.duration, { color: textColor }]}>
            {displayTime}
          </ThemedText>
        </View>
      </View>

      {/* Timestamp */}
      <ThemedText style={[styles.timestamp, { color: timeColor }]}>
        {timestamp}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    borderRadius: 16,
    padding: 10,
    width: 220,
  },
  bubbleOwn: {
    borderBottomRightRadius: 4,
  },
  bubbleOther: {
    borderBottomLeftRadius: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressSection: {
    flex: 1,
    gap: 4,
  },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 2,
  },
  duration: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  timestamp: {
    fontSize: 11,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
});
