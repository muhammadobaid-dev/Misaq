import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import {
  isExpoGo,
  acceptCall,
  declineCall,
  endCall,
  missedCall,
} from '@/lib/video-call-service';
import {
  ZegoUIKitPrebuiltCall,
  ONE_ON_ONE_VIDEO_CALL_CONFIG,
} from '@/lib/zego-sdk';

export default function VideoCallScreen() {
  const {
    callId,
    conversationId,
    callerName,
    calleeName,
    isIncoming,
  } = useLocalSearchParams<{
    callId: string;
    conversationId: string;
    callerId: string;
    calleeId: string;
    callerName: string;
    calleeName: string;
    isIncoming: string;
  }>();

  const router = useRouter();
  const { user } = useAuth();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const [accepted, setAccepted] = useState(false);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const missTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const incoming = isIncoming === 'true';
  const currentUserId = user?.id ?? '';
  const zegoUserID = currentUserId.replace(/-/g, '_');
  const zegoCallID = (conversationId ?? '').replace(/-/g, '_');

  // Pulsing animation for incoming call icon
  useEffect(() => {
    if (!incoming || accepted) return;

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.3,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [incoming, accepted]);

  // Auto-miss timeout for incoming calls
  useEffect(() => {
    if (!incoming || accepted) return;

    missTimeout.current = setTimeout(async () => {
      try {
        await missedCall(callId);
      } catch {}
      if (router.canGoBack()) router.back();
    }, 60000);

    return () => {
      if (missTimeout.current) clearTimeout(missTimeout.current);
    };
  }, [incoming, accepted, callId]);

  const handleAccept = async () => {
    if (missTimeout.current) clearTimeout(missTimeout.current);
    try {
      await acceptCall(callId);
      setAccepted(true);
    } catch (e) {
      console.error('Failed to accept call:', e);
    }
  };

  const handleDecline = async () => {
    if (missTimeout.current) clearTimeout(missTimeout.current);
    try {
      await declineCall(callId);
    } catch {}
    if (router.canGoBack()) router.back();
  };

  const handleHangUp = async () => {
    try {
      await endCall(callId);
    } catch {}
    if (router.canGoBack()) router.back();
  };

  // ─── Expo Go / SDK unavailable guard ─────────────────────────────

  if (isExpoGo() || !ZegoUIKitPrebuiltCall) {
    return (
      <SafeAreaView style={styles.expoGoContainer}>
        <View style={styles.expoGoContent}>
          <Ionicons name="videocam-off-outline" size={64} color={colors.onAccent} />
          <ThemedText style={[styles.expoGoTitle, { color: colors.onAccent }]}>
            Video Calls Not Available
          </ThemedText>
          <ThemedText style={styles.expoGoMessage}>
            {"Video calls are not available in development mode. You'll be able to make video calls once the app is published to the App Store and Google Play."}
          </ThemedText>
          <Pressable
            style={[styles.expoGoButton, { backgroundColor: colors.tint }]}
            onPress={() => router.back()}
          >
            <ThemedText style={[styles.expoGoButtonText, { color: colors.onAccent }]}>Go Back</ThemedText>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // ─── Incoming call screen (before accept) ────────────────────────

  if (incoming && !accepted) {
    return (
      <View style={styles.incomingContainer}>
        <View style={styles.incomingContent}>
          <ThemedText style={styles.incomingLabel}>Incoming Call</ThemedText>
          <ThemedText style={[styles.incomingName, { color: colors.onAccent }]}>{callerName}</ThemedText>

          <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
            <View style={styles.incomingIconCircle}>
              <Ionicons name="videocam" size={48} color={colors.onAccent} />
            </View>
          </Animated.View>
        </View>

        <View style={styles.incomingActions}>
          <Pressable style={[styles.declineButton, { backgroundColor: colors.error }]} onPress={handleDecline}>
            <Ionicons name="close" size={32} color={colors.onAccent} />
          </Pressable>
          <Pressable style={[styles.acceptButton, { backgroundColor: colors.success }]} onPress={handleAccept}>
            <Ionicons name="call" size={32} color={colors.onAccent} />
          </Pressable>
        </View>
      </View>
    );
  }

  // ─── ZegoCloud call UI ───────────────────────────────────────────

  const displayName = incoming ? calleeName : callerName;

  return (
    <View style={styles.callContainer}>
      <ZegoUIKitPrebuiltCall
        appID={Number(process.env.EXPO_PUBLIC_ZEGO_APP_ID)}
        appSign={process.env.EXPO_PUBLIC_ZEGO_APP_SIGN ?? ''}
        userID={zegoUserID}
        userName={displayName ?? 'User'}
        callID={zegoCallID}
        config={{
          ...ONE_ON_ONE_VIDEO_CALL_CONFIG,
          onHangUp: handleHangUp,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Expo Go fallback
  expoGoContainer: {
    flex: 1,
    backgroundColor: '#1a1a2e', // intentional: call screen is dark in both themes
  },
  expoGoContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  expoGoTitle: {
    fontSize: 22,
    fontWeight: '700',
    marginTop: 20,
    textAlign: 'center',
  },
  expoGoMessage: {
    color: 'rgba(255,255,255,0.7)', // intentional: secondary text on dark call screen
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 12,
    marginBottom: 32,
  },
  expoGoButton: {
    paddingVertical: 14,
    paddingHorizontal: 40,
    borderRadius: 12,
  },
  expoGoButtonText: {
    fontSize: 17,
    fontWeight: '600',
  },

  // Incoming call
  incomingContainer: {
    flex: 1,
    backgroundColor: '#1a1a2e', // intentional: call screen is dark in both themes
    justifyContent: 'space-between',
    paddingVertical: 80,
  },
  incomingContent: {
    alignItems: 'center',
    gap: 16,
  },
  incomingLabel: {
    color: 'rgba(255,255,255,0.6)', // intentional: secondary text on dark call screen
    fontSize: 16,
    fontWeight: '500',
  },
  incomingName: {
    fontSize: 32,
    fontWeight: '700',
    marginBottom: 24,
  },
  incomingIconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.15)', // intentional: translucent scrim on dark call screen
    justifyContent: 'center',
    alignItems: 'center',
  },
  incomingActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 60,
  },
  declineButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
  },
  acceptButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Active call
  callContainer: {
    flex: 1,
  },
});
