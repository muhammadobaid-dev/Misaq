import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { VerifiedBadge } from '@/components/verified-badge';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { COUNTRY_OPTIONS } from '@/lib/profile-schemas';
import { parseLocalDate } from '@/lib/date-utils';
import { DiscoverPhotoCarousel } from './discover-photo-carousel';
import type { Profile } from '@/types/profile';

// Translucent white over photography — intentional, theme-independent (like the scrims).
const OVERLAY_WHITE = 'rgba(255,255,255,0.85)';

function calculateAge(dob: string): number {
  const birth = parseLocalDate(dob);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

function getCountryLabel(code: string): string {
  const found = COUNTRY_OPTIONS.find((c) => c.value === code);
  return found ? found.label : code;
}

type DiscoverCardProps = {
  profile: Profile;
  score: number;
  /** Page width in px for the carousel. */
  width: number;
  /** Status-bar inset so the score chip / dots clear the notch. */
  topInset?: number;
  onViewProfile: () => void;
  /** Optional shared value (0..1) driving an orange-border flash overlay —
   *  used by the home screen's Interested-pulse choreography. */
  glowValue?: SharedValue<number>;
};

export function DiscoverCard({ profile, score, width, topInset = 12, onViewProfile, glowValue }: DiscoverCardProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const age = profile.date_of_birth ? calculateAge(profile.date_of_birth) : null;
  const location = profile.country ? getCountryLabel(profile.country) : null;
  const showScore = score >= 50;
  const scoreColor = score >= 70 ? colors.success : colors.amber;

  const glowAnimatedStyle = useAnimatedStyle(() => ({
    opacity: glowValue?.value ?? 0,
  }));

  return (
    <View style={[styles.card, { backgroundColor: colors.border }]}>
      {/* Tap anywhere on the photo navigates to the match profile. The inner
          horizontal ScrollView keeps swipe-paging — RN's responder system
          gives horizontal pans to the ScrollView; Pressable only fires when
          the touch ends without movement. */}
      <Pressable onPress={onViewProfile} style={StyleSheet.absoluteFill}>
        <DiscoverPhotoCarousel photoUrls={profile.photo_urls ?? []} width={width} topInset={topInset + 6} />
      </Pressable>

      {/* Top scrim so status-bar text + dots stay legible over bright photos */}
      <LinearGradient
        colors={['rgba(0,0,0,0.5)', 'transparent']}
        style={[styles.topScrim, { height: topInset + 56 }]}
        pointerEvents="none"
      />

      {/* Compatibility chip */}
      {showScore && (
        <View style={[styles.scoreChip, { backgroundColor: scoreColor, top: topInset + 10 }]}>
          <Ionicons name="sparkles" size={13} color={colors.onAccent} />
          <ThemedText style={[styles.scoreText, { color: colors.onAccent }]}>{score}% match</ThemedText>
        </View>
      )}

      {/* Bottom scrim for name/location legibility */}
      <LinearGradient
        colors={['transparent', 'rgba(0,0,0,0.88)']}
        style={styles.bottomScrim}
        pointerEvents="none"
      />

      <Pressable onPress={onViewProfile} style={styles.info}>
        <View style={styles.nameRow}>
          <ThemedText style={[styles.name, { color: colors.onAccent }]} numberOfLines={1}>
            {profile.full_name ?? 'Someone'}
          </ThemedText>
          {profile.verification_status === 'verified' && <VerifiedBadge size={22} verified />}
        </View>

        {(age !== null || location) && (
          <View style={styles.metaRow}>
            {age !== null && (
              <ThemedText style={[styles.meta, styles.tnum]}>{String(age)}</ThemedText>
            )}
            {location && (
              <>
                <Ionicons
                  name="location-outline"
                  size={15}
                  color={OVERLAY_WHITE}
                  style={{ marginLeft: age !== null ? 10 : 0, marginRight: 3 }}
                />
                <ThemedText style={styles.meta} numberOfLines={1}>{location}</ThemedText>
              </>
            )}
          </View>
        )}

        <View style={styles.viewProfileRow}>
          <ThemedText style={[styles.viewProfile, { color: colors.onAccent }]}>View profile</ThemedText>
          <Ionicons name="chevron-forward" size={16} color={colors.onAccent} />
        </View>
      </Pressable>

      {/* Orange-border glow flash — driven by the home screen during the
          Interested pulse. Rendered last so it sits above all other layers,
          and pointerEvents-none so it never intercepts taps. */}
      {glowValue && (
        <Animated.View
          style={[styles.glowOverlay, { borderColor: colors.tint }, glowAnimatedStyle]}
          pointerEvents="none"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 24,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  topScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  scoreChip: {
    position: 'absolute',
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 20,
    borderCurve: 'continuous',
  },
  scoreText: {
    fontSize: 13,
    fontWeight: '700',
  },
  bottomScrim: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '45%',
  },
  info: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    paddingBottom: 22,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  meta: {
    fontSize: 16,
    color: OVERLAY_WHITE,
  },
  tnum: {
    fontVariant: ['tabular-nums'],
  },
  viewProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 12,
  },
  viewProfile: {
    fontSize: 14,
    fontWeight: '600',
  },
  glowOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 3,
    borderRadius: 24,
    borderCurve: 'continuous',
  },
});
