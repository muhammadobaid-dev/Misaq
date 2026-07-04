import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { DiscoverCard } from '@/components/matching/discover-card';
import { DiscoverActions } from '@/components/matching/discover-actions';
import { MatchSkeleton } from '@/components/matching/match-skeleton';
import { MutualMatchModal } from '@/components/matching/mutual-match-modal';
import { PassFeedbackModal, type PassReason } from '@/components/matching/pass-feedback-modal';
import { EmptyState } from '@/components/ui/empty-state';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import { findNextMatch, recordAction } from '@/lib/matching-service';
import { setMatchProfile, consumeMatchNeedsRefresh } from '@/lib/match-profile-store';
import { getPassCount, incrementPassCount, shouldShowFeedback } from '@/lib/feedback-storage';
import type { Profile } from '@/types/profile';
import type { MatchResult } from '@/types/matching';

export default function HomeScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { user, profile: authProfile, refreshProfile } = useAuth();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const CARD_W = windowWidth - 24;

  const [currentMatch, setCurrentMatch] = useState<MatchResult>(null);
  const [loading, setLoading] = useState(true);
  // True only while the post-pass 15 s cooldown skeleton is showing — used to
  // label the skeleton ("Finding your next match"). Stays false for initial
  // mount, refresh button, and the post-mutual-modal load.
  const [searchingNext, setSearchingNext] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [showMutualModal, setShowMutualModal] = useState(false);
  const [mutualProfile, setMutualProfile] = useState<Profile | null>(null);
  const [mutualConversationId, setMutualConversationId] = useState<string | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [passCount, setPassCount] = useState(0);

  // ─── Card animation shared values ─────────────────────────────────
  // Entrance + swipe-out exit.
  const tx = useSharedValue(0);
  const ty = useSharedValue(20);
  const rot = useSharedValue(0);
  const op = useSharedValue(0);
  const sc = useSharedValue(0.9);

  // Press-to-tilt — finger position relative to card top-left, normalised
  // pressed state, measured card dimensions.
  const touchX = useSharedValue(0);
  const touchY = useSharedValue(0);
  const cardW = useSharedValue(CARD_W);
  const cardH = useSharedValue(600); // overwritten on first onLayout

  const pressed01 = useSharedValue(0);

  // Glow border flash on Interested.
  const glow = useSharedValue(0);

  // ─── Tilt gesture (Manual: observes touches, never claims responder) ──
  const tiltGesture = Gesture.Manual()
    .onTouchesDown((e) => {
      'worklet';
      const t = e.changedTouches[0];
      if (!t) return;
      touchX.value = t.x;
      touchY.value = t.y;
      pressed01.value = withSpring(1, { damping: 15, stiffness: 200 });
    })
    .onTouchesMove((e) => {
      'worklet';
      const t = e.allTouches[0];
      if (!t) return;
      touchX.value = t.x;
      touchY.value = t.y;
    })
    .onTouchesUp(() => {
      'worklet';
      pressed01.value = withSpring(0, { damping: 15, stiffness: 150 });
    })
    .onTouchesCancelled(() => {
      'worklet';
      // Triggered when the carousel ScrollView claims the responder mid-touch;
      // without this the tilt stays stuck after a horizontal page swipe.
      pressed01.value = withSpring(0, { damping: 15, stiffness: 150 });
    });

  const animatedCardStyle = useAnimatedStyle(() => {
    const rotY = interpolate(
      touchX.value,
      [0, cardW.value],
      [-4, 4],
      Extrapolation.CLAMP,
    );
    // Y axis inverted: finger at top of card tilts the card top toward the viewer.
    const rotX = interpolate(
      touchY.value,
      [0, cardH.value],
      [4, -4],
      Extrapolation.CLAMP,
    );
    const liftScale = interpolate(pressed01.value, [0, 1], [1, 1.02]);
    // Tilt only applies while pressed; multiplied by pressed01 so release
    // springs both pressed01 → 0 AND the rotation back to 0 in one motion.
    const tiltY = rotY * pressed01.value;
    const tiltX = rotX * pressed01.value;

    // Animated shadow that deepens while pressed.
    const shadowElev = interpolate(pressed01.value, [0, 1], [12, 18]);
    const shadowBlur = interpolate(pressed01.value, [0, 1], [28, 40]);
    const shadowOpacity = interpolate(pressed01.value, [0, 1], [0.22, 0.30]);

    return {
      opacity: op.value,
      boxShadow: `0px ${shadowElev}px ${shadowBlur}px rgba(0,0,0,${shadowOpacity})`,
      transform: [
        { perspective: 1200 },
        { translateX: tx.value },
        { translateY: ty.value },
        { rotateX: `${tiltX}deg` },
        { rotateY: `${tiltY}deg` },
        { rotateZ: `${rot.value}deg` },
        { scale: sc.value * liftScale },
      ],
    };
  });

  const resetCardToEntrance = useCallback(() => {
    tx.value = 0;
    rot.value = 0;
    ty.value = 20;
    sc.value = 0.9;
    op.value = 0;
  }, [tx, rot, ty, sc, op]);

  const runExit = useCallback(
    (dir: 'left' | 'right', cb: () => void) => {
      const sign = dir === 'left' ? -1 : 1;

      // Snappy spring throw — low damping for the "tossed" feel.
      const throwSpring = { damping: 8, stiffness: 100, mass: 1 };

      rot.value = withSpring(sign * 15, throwSpring);
      ty.value = withSpring(50, throwSpring);
      sc.value = withSpring(0.85, throwSpring);
      tx.value = withSpring(sign * CARD_W * 1.4, throwSpring, (finished) => {
        if (finished) runOnJS(cb)();
      });

      // Opacity fades over the last ~30 % of the throw window.
      op.value = withDelay(
        180,
        withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }),
      );
    },
    [rot, ty, sc, op, tx, CARD_W],
  );

  // Load pass count on mount
  useEffect(() => {
    getPassCount().then(setPassCount);
  }, []);

  const hasPhotos = (authProfile?.photo_urls?.length ?? 0) > 0;
  const verificationStatus = authProfile?.verification_status ?? 'unverified';
  const isVerified = verificationStatus === 'verified';

  const loadNextMatch = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const result = await findNextMatch(user.id);
    setCurrentMatch(result);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    if (user && hasPhotos && isVerified) {
      loadNextMatch();
    } else {
      setLoading(false);
    }
  }, [user, hasPhotos, isVerified, loadNextMatch]);

  // Spring the card in whenever a new match becomes visible.
  // Card starts behind (scale 0.9, ty 20, op 0) and steps forward.
  useEffect(() => {
    if (loading || !currentMatch) return;
    tx.value = 0;
    rot.value = 0;
    ty.value = 20;
    sc.value = 0.9;
    op.value = 0;

    sc.value = withSpring(1, { damping: 14, stiffness: 100 });
    ty.value = withSpring(0, { damping: 14, stiffness: 100 });
    op.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentMatch?.candidate.id, loading]);

  // Reload match if a block happened while viewing profile
  useFocusEffect(
    useCallback(() => {
      if (consumeMatchNeedsRefresh() && user) {
        loadNextMatch();
      }
    }, [user, loadNextMatch])
  );

  const executePass = useCallback(async (reason?: PassReason) => {
    if (!user || !currentMatch) return;
    setActionLoading(true);
    await recordAction(user.id, currentMatch.candidate.id, 'passed', currentMatch.score, reason);
    const newCount = await incrementPassCount();
    setPassCount(newCount);
    setActionLoading(false);
    // Show the "Finding your next match" skeleton for at least 15 s so each
    // candidate feels considered. findNextMatch runs in parallel — we only
    // delay the *reveal*, not the network round-trip.
    setSearchingNext(true);
    setLoading(true);
    const [next] = await Promise.all([
      findNextMatch(user.id),
      new Promise<void>((resolve) => setTimeout(resolve, 15000)),
    ]);
    setCurrentMatch(next);
    setLoading(false);
    setSearchingNext(false);
  }, [user, currentMatch]);

  const doInterested = useCallback(async () => {
    if (!user || !currentMatch) return;
    setActionLoading(true);
    const result = await recordAction(user.id, currentMatch.candidate.id, 'accepted', currentMatch.score);
    setActionLoading(false);

    if (result.mutual) {
      // Show modal BEFORE loading next match — otherwise the loading state
      // unmounts the modal before it can display
      setMutualProfile(currentMatch.candidate);
      setMutualConversationId(result.conversationId ?? null);
      setShowMutualModal(true);
      // loadNextMatch will be called when modal is closed
    } else {
      await loadNextMatch();
    }
  }, [user, currentMatch, loadNextMatch]);

  const handlePassPress = () => {
    if (!user || !currentMatch || actionLoading) return;
    if (shouldShowFeedback(passCount)) {
      setShowFeedback(true);
      return;
    }
    runExit('left', () => {
      resetCardToEntrance();
      executePass();
    });
  };

  const handleInterestedPress = () => {
    if (!user || !currentMatch || actionLoading) return;

    // Pulse: 1 → 1.05 → 1 over ~300 ms via sequenced springs.
    sc.value = withSequence(
      withSpring(1.05, { damping: 10, stiffness: 220 }),
      withSpring(1.0, { damping: 12, stiffness: 220 }),
    );

    // Glow border flash: 0 → 0.4 → 0 over ~400 ms.
    glow.value = withSequence(
      withTiming(0.4, { duration: 120, easing: Easing.out(Easing.quad) }),
      withTiming(0.0, { duration: 280, easing: Easing.in(Easing.quad) }),
    );

    // After the pulse settles, run the existing exit + mutual-match flow.
    setTimeout(() => {
      runExit('right', () => {
        resetCardToEntrance();
        doInterested();
      });
    }, 300);
  };

  const handleFeedbackSubmit = (reason: PassReason) => {
    setShowFeedback(false);
    runExit('left', () => {
      resetCardToEntrance();
      executePass(reason);
    });
  };

  const handleFeedbackSkip = () => {
    setShowFeedback(false);
    runExit('left', () => {
      resetCardToEntrance();
      executePass();
    });
  };

  const handleViewProfile = () => {
    if (!currentMatch) return;
    setMatchProfile(currentMatch.candidate, currentMatch.score);
    router.push('/match-profile');
  };

  const handleCloseMutualModal = () => {
    setShowMutualModal(false);
    setMutualProfile(null);
    setMutualConversationId(null);
    // Load next match after modal is dismissed
    loadNextMatch();
  };

  const handleChatWithMatch = () => {
    if (!mutualProfile || !mutualConversationId) return;
    setShowMutualModal(false);
    router.push({
      pathname: '/chat/[conversationId]',
      params: {
        conversationId: mutualConversationId,
        matchName: mutualProfile.full_name ?? '',
        matchPhoto: mutualProfile.photo_urls?.[0] ?? '',
        matchVerified: mutualProfile.verification_status === 'verified' ? '1' : '0',
      },
    } as any);
    setMutualProfile(null);
    setMutualConversationId(null);
    // Load next match in the background
    loadNextMatch();
  };

  // Render the main content based on state
  const renderContent = () => {
    // No photos state
    if (!hasPhotos && !loading) {
      return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
          <ThemedView style={styles.centered}>
            <Ionicons name="camera-outline" size={64} color={colors.icon} />
            <ThemedText type="subtitle" style={styles.emptyTitle}>
              Upload at least 1 photo
            </ThemedText>
            <ThemedText style={[styles.emptySubtitle, { color: colors.icon }]}>
              Add a photo to your profile to start seeing matches
            </ThemedText>
            <Pressable
              onPress={() => router.push('/(tabs)/profile')}
              style={[styles.ctaButton, { backgroundColor: colors.tint }]}
            >
              <ThemedText style={[styles.ctaText, { color: colors.onAccent }]}>Go to Profile</ThemedText>
            </Pressable>
          </ThemedView>
        </SafeAreaView>
      );
    }

    // Verification gate — show after photos check, before matches
    if (hasPhotos && !isVerified && !loading) {
      return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
          <ThemedView style={styles.centered}>
            {verificationStatus === 'pending_review' ? (
              <>
                <Ionicons name="time-outline" size={64} color={colors.amber} />
                <ThemedText type="subtitle" style={styles.emptyTitle}>
                  Verification Under Review
                </ThemedText>
                <ThemedText style={[styles.emptySubtitle, { color: colors.icon }]}>
                  {"We're reviewing your identity. Check back soon InshAllah."}
                </ThemedText>
                <Pressable
                  onPress={refreshProfile}
                  style={[styles.ctaButton, { backgroundColor: colors.tint }]}
                >
                  <ThemedText style={[styles.ctaText, { color: colors.onAccent }]}>Refresh</ThemedText>
                </Pressable>
              </>
            ) : verificationStatus === 'rejected' ? (
              <>
                <Ionicons name="warning-outline" size={64} color={colors.error} />
                <ThemedText type="subtitle" style={styles.emptyTitle}>
                  Verification Failed
                </ThemedText>
                <ThemedText style={[styles.emptySubtitle, { color: colors.icon }]}>
                  Your identity verification was not successful. Please try again with a clear selfie
                  that matches your profile photo.
                </ThemedText>
                <Pressable
                  onPress={() => router.push('/verification' as any)}
                  style={[styles.ctaButton, { backgroundColor: colors.tint }]}
                >
                  <ThemedText style={[styles.ctaText, { color: colors.onAccent }]}>Try Again</ThemedText>
                </Pressable>
              </>
            ) : (
              <>
                <Ionicons name="shield-checkmark-outline" size={64} color={colors.tint} />
                <ThemedText type="subtitle" style={styles.emptyTitle}>
                  Verify Yourself to Start Seeing Matches
                </ThemedText>
                <ThemedText style={[styles.emptySubtitle, { color: colors.icon }]}>
                  {"We need to confirm you're a real person. Quick selfie + ID upload."}
                </ThemedText>
                <Pressable
                  onPress={() => router.push('/verification' as any)}
                  style={[styles.ctaButton, { backgroundColor: colors.tint }]}
                >
                  <ThemedText style={[styles.ctaText, { color: colors.onAccent }]}>Verify Now</ThemedText>
                </Pressable>
              </>
            )}
          </ThemedView>
        </SafeAreaView>
      );
    }

    // Loading state — full-screen shimmer skeleton. Labelled only when the
    // pass-cooldown is driving it; mount/refresh/post-mutual loads stay silent.
    if (loading) {
      return (
        <MatchSkeleton
          label={searchingNext ? 'Finding your next match' : undefined}
          countdownSeconds={searchingNext ? 15 : undefined}
        />
      );
    }

    // No matches state
    if (!currentMatch) {
      return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
          <EmptyState
            lottieSource={require('@/assets/animations/searching.json')}
            title="No more matches right now"
            subtitle="Check back later InshAllah"
            cta={
              <Pressable
                onPress={loadNextMatch}
                style={[styles.ctaButton, { backgroundColor: colors.tint }]}
              >
                <ThemedText style={[styles.ctaText, { color: colors.onAccent }]}>Refresh</ThemedText>
              </Pressable>
            }
          />
        </SafeAreaView>
      );
    }

    // Match card state — full-bleed animated hero card + floating actions
    return (
      <View style={[styles.matchRoot, { backgroundColor: colors.background }]}>
        <StatusBar style="light" />
        <View style={styles.stage}>
          {/* Decorative depth card behind (one-at-a-time: not a real next match) */}
          <View
            style={[
              styles.backCard,
              { backgroundColor: colors.cardBackground, borderColor: colors.border },
            ]}
            pointerEvents="none"
          />
          <GestureDetector gesture={tiltGesture}>
            <Animated.View
              style={[styles.frontCard, animatedCardStyle]}
              onLayout={(e) => {
                cardW.value = e.nativeEvent.layout.width;
                cardH.value = e.nativeEvent.layout.height;
              }}
            >
              <DiscoverCard
                profile={currentMatch.candidate}
                score={currentMatch.score}
                width={CARD_W}
                topInset={insets.top}
                onViewProfile={handleViewProfile}
                glowValue={glow}
              />
            </Animated.View>
          </GestureDetector>
        </View>
        <View style={{ paddingBottom: insets.bottom > 0 ? 8 : 12 }}>
          <DiscoverActions
            onPass={handlePassPress}
            onInterested={handleInterestedPress}
            disabled={actionLoading}
          />
        </View>
      </View>
    );
  };

  return (
    <>
      {renderContent()}
      <MutualMatchModal
        visible={showMutualModal}
        matchedProfile={mutualProfile}
        onClose={handleCloseMutualModal}
        onChat={handleChatWithMatch}
      />
      <PassFeedbackModal
        visible={showFeedback}
        onSubmit={handleFeedbackSubmit}
        onSkip={handleFeedbackSkip}
      />
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  matchRoot: {
    flex: 1,
  },
  stage: {
    flex: 1,
    marginHorizontal: 12,
    marginBottom: 14,
  },
  backCard: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 1,
    opacity: 0.5,
    transform: [{ scale: 0.94 }, { translateY: 8 }],
  },
  frontCard: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 24,
    borderCurve: 'continuous',
    // boxShadow moved to animatedCardStyle so it can react to press lift.
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyTitle: {
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtitle: {
    marginTop: 8,
    textAlign: 'center',
    lineHeight: 20,
  },
  ctaButton: {
    marginTop: 24,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },
  ctaText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
