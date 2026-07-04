import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import LottieView from 'lottie-react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { ThemedText } from '@/components/themed-text';
import { PressableScale } from '@/components/ui/pressable-scale';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import type { Profile } from '@/types/profile';

type MutualMatchModalProps = {
  visible: boolean;
  matchedProfile: Profile | null;
  onClose: () => void;
  onChat: () => void;
};

function Celebration({
  matchedProfile,
  myPhoto,
  onClose,
  onChat,
}: {
  matchedProfile: Profile;
  myPhoto?: string;
  onClose: () => void;
  onChat: () => void;
}) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const card = useSharedValue(0);
  useEffect(() => {
    card.value = withSpring(1, { damping: 12, stiffness: 140 });
    if (process.env.EXPO_OS === 'ios') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  }, [card]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: interpolate(card.value, [0, 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(card.value, [0, 1], [0.8, 1]) }],
  }));

  const theirPhoto = matchedProfile.photo_urls?.[0];

  return (
    <Animated.View style={styles.overlay}>
      {/* Full-screen celebration Lottie behind the card. Plays once on mount. */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <LottieView
          source={require('@/assets/animations/celebration.json')}
          autoPlay
          loop={false}
          resizeMode="cover"
          style={StyleSheet.absoluteFill}
        />
      </View>

      <Animated.View style={[styles.card, { backgroundColor: colors.cardBackground }, cardStyle]}>
        <Pressable onPress={onClose} style={styles.closeButton} hitSlop={10}>
          <Ionicons name="close" size={24} color={colors.icon} />
        </Pressable>

        <View style={styles.photos}>
          {myPhoto && (
            <Image
              source={{ uri: myPhoto }}
              style={[styles.photo, styles.photoLeft, { borderColor: colors.cardBackground }]}
              contentFit="cover"
            />
          )}
          {theirPhoto && (
            <Image
              source={{ uri: theirPhoto }}
              style={[styles.photo, { borderColor: colors.cardBackground }]}
              contentFit="cover"
            />
          )}
        </View>

        <ThemedText style={styles.title}>{"Masha'Allah"}</ThemedText>
        <ThemedText style={[styles.subtitle, { color: colors.tint }]}>{"It's a Match!"}</ThemedText>

        <ThemedText type="defaultSemiBold" style={styles.name}>
          {matchedProfile.full_name}
        </ThemedText>
        <ThemedText style={[styles.description, { color: colors.icon }]}>
          You both expressed interest in each other
        </ThemedText>

        <PressableScale
          onPress={onChat}
          hapticStyle="medium"
          style={[styles.button, { backgroundColor: colors.tint }]}
        >
          <Ionicons name="chatbubbles-outline" size={20} color={colors.onAccent} style={{ marginRight: 8 }} />
          <ThemedText style={[styles.buttonText, { color: colors.onAccent }]}>Chat with them</ThemedText>
        </PressableScale>
      </Animated.View>
    </Animated.View>
  );
}

export function MutualMatchModal({ visible, matchedProfile, onClose, onChat }: MutualMatchModalProps) {
  const { profile: authProfile } = useAuth();
  // Bump on each open so the celebration animations replay from the start.
  const [runId, setRunId] = useState(0);
  useEffect(() => {
    if (visible) setRunId((n) => n + 1);
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {visible && matchedProfile && (
        <Celebration
          key={runId}
          matchedProfile={matchedProfile}
          myPhoto={authProfile?.photo_urls?.[0]}
          onClose={onClose}
          onChat={onChat}
        />
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)', // intentional: celebration backdrop
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  card: {
    width: '100%',
    borderRadius: 24,
    borderCurve: 'continuous',
    padding: 32,
    paddingTop: 40,
    alignItems: 'center',
    boxShadow: '0 12px 32px rgba(0,0,0,0.3)',
  },
  closeButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 1,
    padding: 4,
  },
  photos: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  photo: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
  },
  photoLeft: {
    marginRight: -24,
    zIndex: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 18,
  },
  name: {
    fontSize: 20,
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
  },
  button: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
