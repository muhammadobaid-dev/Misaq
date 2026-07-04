import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAudioRecorder, AudioModule, RecordingPresets } from 'expo-audio';
import { ThemedText } from '@/components/themed-text';

type VoiceRecorderProps = {
  onSend: (uri: string, durationSeconds: number) => Promise<void>;
  onCancel: () => void;
  colors: {
    tint: string;
    text: string;
    border: string;
    background: string;
    [key: string]: string;
  };
};

const MAX_DURATION = 120; // seconds
const MIN_DURATION = 1; // seconds

export function VoiceRecorder({ onSend, onCancel, colors }: VoiceRecorderProps) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [elapsed, setElapsed] = useState(0);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const pulseAnim = useRef(new Animated.Value(0.3)).current;
  const barAnims = useRef(
    Array.from({ length: 5 }, () => new Animated.Value(0.3))
  ).current;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Request permission and start recording on mount
  useEffect(() => {
    let mounted = true;

    async function startRecording() {
      const { granted } = await AudioModule.requestRecordingPermissionsAsync();
      if (!mounted) return;

      if (!granted) {
        Alert.alert(
          'Microphone Permission',
          'Please allow microphone access in Settings to send voice messages.'
        );
        onCancel();
        return;
      }

      setPermissionGranted(true);
      console.log('[VoiceRecorder] Calling prepareToRecordAsync...');
      await recorder.prepareToRecordAsync();
      console.log('[VoiceRecorder] prepareToRecordAsync done, calling record()');
      recorder.record();
      console.log('[VoiceRecorder] record() called');
    }

    startRecording();

    return () => {
      mounted = false;
    };
  }, []);

  // Timer
  useEffect(() => {
    if (!permissionGranted) return;

    timerRef.current = setInterval(() => {
      setElapsed((prev) => {
        const next = prev + 1;
        if (next >= MAX_DURATION) {
          // Auto-stop at max duration
          handleSend();
        }
        return next;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [permissionGranted]);

  // Pulsing red dot animation
  useEffect(() => {
    if (!permissionGranted) return;

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.3,
          duration: 600,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [permissionGranted]);

  // Waveform bar animations
  useEffect(() => {
    if (!permissionGranted) return;

    const animations = barAnims.map((anim) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: 0.3 + Math.random() * 0.7,
            duration: 200 + Math.random() * 300,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.2 + Math.random() * 0.3,
            duration: 200 + Math.random() * 300,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      )
    );
    animations.forEach((a) => a.start());
    return () => animations.forEach((a) => a.stop());
  }, [permissionGranted]);

  const formatTime = (seconds: number): string => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleCancel = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    try {
      await recorder.stop();
    } catch {}
    onCancel();
  };

  const handleSend = async () => {
    if (timerRef.current) clearInterval(timerRef.current);

    console.log('[VoiceRecorder] handleSend called, elapsed:', elapsed);
    console.log('[VoiceRecorder] recorder.isRecording:', recorder.isRecording);
    console.log('[VoiceRecorder] recorder.uri (before stop):', recorder.uri);

    try {
      await recorder.stop();
      console.log('[VoiceRecorder] recorder.stop() resolved');
    } catch (e) {
      console.log('[VoiceRecorder] recorder.stop() error:', e);
    }

    // recorder.uri is React state (may be stale in this closure).
    // getStatus().url reads directly from the native module.
    const status = recorder.getStatus();
    console.log('[VoiceRecorder] getStatus() after stop:', JSON.stringify(status));
    console.log('[VoiceRecorder] recorder.uri (after stop):', recorder.uri);

    if (elapsed < MIN_DURATION) {
      Alert.alert('Too Short', 'Recording must be at least 1 second.');
      onCancel();
      return;
    }

    const uri = recorder.uri || status.url;
    if (!uri) {
      console.error('[VoiceRecorder] No URI from recorder.uri or getStatus().url');
      Alert.alert('Error', `Recording URI is null. isRecording=${recorder.isRecording}, elapsed=${elapsed}s. Check console logs.`);
      onCancel();
      return;
    }

    console.log('[VoiceRecorder] Calling onSend with uri:', uri, 'duration:', elapsed);
    await onSend(uri, elapsed);
  };

  return (
    <View style={[styles.container, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
      {/* Cancel button */}
      <Pressable onPress={handleCancel} style={styles.cancelButton}>
        <Ionicons name="close" size={22} color={colors.text} />
      </Pressable>

      {/* Red pulsing dot */}
      <Animated.View style={[styles.redDot, { opacity: pulseAnim, backgroundColor: colors.error }]} />

      {/* Timer */}
      <ThemedText style={[styles.timer, { color: colors.text }]}>
        {formatTime(elapsed)}
      </ThemedText>

      {/* Waveform bars */}
      <View style={styles.waveform}>
        {barAnims.map((anim, i) => (
          <Animated.View
            key={i}
            style={[
              styles.bar,
              {
                backgroundColor: colors.error,
                transform: [{ scaleY: anim }],
              },
            ]}
          />
        ))}
      </View>

      {/* Send button */}
      <Pressable
        onPress={handleSend}
        style={[styles.sendButton, { backgroundColor: colors.tint }]}
      >
        <Ionicons name="arrow-up" size={20} color={colors.onAccent} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  cancelButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  redDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  timer: {
    fontSize: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    minWidth: 40,
  },
  waveform: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 32,
  },
  bar: {
    width: 4,
    height: 28,
    borderRadius: 2,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
