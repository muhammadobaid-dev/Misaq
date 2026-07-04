import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  Extrapolation,
  FadeInDown,
  interpolate,
  useAnimatedProps,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { VerifiedBadge } from '@/components/verified-badge';
import { ProfileSectionCard } from '@/components/profile/profile-section-card';
import { DetailRow } from '@/components/profile/detail-row';
import { InterestChips } from '@/components/profile/interest-chips';
import {
  formatBeard,
  formatCountry,
  formatEducation,
  formatEthnicity,
  formatHeight,
  formatHijab,
  formatInterest,
  formatIslamicKnowledge,
  formatLivingArrangement,
  formatMaritalStatus,
  formatNiqab,
  formatPolygamy,
  formatPracticing,
  formatPrayer,
  formatQuran,
  formatRelocate,
  formatSect,
  formatSmoking,
  formatThobe,
  formatTimeline,
  formatWifeWorking,
} from '@/lib/format-profile-values';
import type { Profile } from '@/types/profile';
import { parseLocalDate } from '@/lib/date-utils';

type MatchProfileContentProps = {
  profile: Profile;
  score: number;
};

function calculateAge(dob: string): number {
  const birth = parseLocalDate(dob);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

function getMatchSummary(score: number): string {
  if (score >= 85) return 'Strong alignment on deen, values, and lifestyle preferences';
  if (score >= 70) return 'Good compatibility on core values and religious practice';
  if (score >= 50) return 'Some shared values worth exploring together';
  return 'Different backgrounds that could complement each other';
}

export function MatchProfileContent({ profile, score }: MatchProfileContentProps) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];

  const age = profile.date_of_birth ? calculateAge(profile.date_of_birth) : null;
  const location = [profile.city, formatCountry(profile.country)].filter(Boolean).join(', ');

  const isFemale = profile.gender === 'female';

  return (
    <ScrollView contentContainerStyle={styles.scrollContent}>
      {/* Paged photo carousel with interpolated dots */}
      <PagedPhotoCarousel photoUrls={profile.photo_urls ?? []} />

      {/* Hero block — name + verified badge + location + ethnicity + languages */}
      <Animated.View
        entering={FadeInDown.delay(0).springify().damping(18).stiffness(170)}
        style={styles.heroBlock}
      >
        <View style={styles.heroNameRow}>
          <ThemedText style={styles.heroName}>
            {profile.full_name}{age !== null ? `, ${age}` : ''}
          </ThemedText>
          <VerifiedBadge size={22} verified={profile.verification_status === 'verified'} />
        </View>
        {location && (
          <View style={styles.heroLocationRow}>
            <Ionicons name="location-outline" size={14} color={colors.icon} />
            <ThemedText style={[styles.heroLocation, { color: colors.icon }]}>{location}</ThemedText>
            {profile.location_verified && (
              <View style={styles.locFlagWrap}>
                <Ionicons name="shield-checkmark" size={12} color={colors.verified} />
                <ThemedText style={[styles.locFlagText, { color: colors.verified }]}>Verified</ThemedText>
              </View>
            )}
            {profile.location_flag === 'full' && !profile.location_verified && (
              <View style={styles.locFlagWrap}>
                <Ionicons name="alert-circle-outline" size={12} color={colors.icon} />
                <ThemedText style={[styles.locFlagText, { color: colors.icon, fontWeight: '400' }]}>
                  Not verified
                </ThemedText>
              </View>
            )}
          </View>
        )}
        {profile.ethnicity && (
          <ThemedText style={[styles.heroDetail, { color: colors.icon }]}>
            {formatEthnicity(profile.ethnicity, profile.ethnicity_other)}
          </ThemedText>
        )}
        {profile.languages?.length > 0 && (
          <ThemedText style={[styles.heroDetail, { color: colors.icon }]}>
            Languages: {profile.languages.join(', ')}
          </ThemedText>
        )}
      </Animated.View>

      {/* Why Misaq matched you — score-driven explainer */}
      <WhyMatchedCard score={score} delay={80} />

      {/* About */}
      {profile.bio && (
        <ProfileSectionCard icon="chatbubble-ellipses-outline" title="About" delay={160}>
          <ThemedText style={styles.bioText}>{profile.bio}</ThemedText>
        </ProfileSectionCard>
      )}

      {/* Religious Info */}
      <ProfileSectionCard icon="book-outline" title="Religious Info" delay={240}>
        <DetailRow icon="star-outline" label="Sect" value={formatSect(profile.sect)} />
        <DetailRow icon="flame-outline" label="Practicing Level" value={formatPracticing(profile.practicing_level)} />
        <DetailRow icon="time-outline" label="Prayer" value={formatPrayer(profile.prayer_frequency)} />
        <DetailRow icon="book-outline" label="Quran Reading" value={formatQuran(profile.quran_reading_level)} />
        <DetailRow icon="school-outline" label="Islamic Knowledge" value={formatIslamicKnowledge(profile.islamic_knowledge)} isLast />
      </ProfileSectionCard>

      {/* Religious Appearance — gender-aware */}
      <ProfileSectionCard
        icon={isFemale ? 'eye-outline' : 'cut-outline'}
        title={isFemale ? 'Hijab / Niqab' : 'Appearance'}
        delay={320}
      >
        {isFemale ? (
          <>
            <DetailRow icon="eye-outline" label="Hijab" value={formatHijab(profile.wears_hijab)} />
            <DetailRow icon="ellipse-outline" label="Niqab" value={formatNiqab(profile.wears_niqab)} isLast />
          </>
        ) : (
          <>
            <DetailRow icon="cut-outline" label="Beard" value={formatBeard(profile.beard_style)} />
            <DetailRow icon="shirt-outline" label="Thobe" value={formatThobe(profile.thobe_wearing)} isLast />
          </>
        )}
      </ProfileSectionCard>

      {/* Personal Details */}
      <ProfileSectionCard icon="briefcase-outline" title="Personal Details" delay={400}>
        <DetailRow icon="resize-outline" label="Height" value={formatHeight(profile.height_cm)} />
        <DetailRow icon="heart-outline" label="Marital Status" value={formatMaritalStatus(profile.marital_status)} />
        {profile.has_children && (
          <DetailRow icon="people-outline" label="Children" value={`${profile.number_of_children}`} />
        )}
        <DetailRow icon="school-outline" label="Education" value={formatEducation(profile.education_level, profile.education_other)} />
        <DetailRow icon="library-outline" label="Field of Study" value={profile.field_of_study} />
        <DetailRow icon="briefcase-outline" label="Occupation" value={profile.occupation} />
        <DetailRow icon="ban-outline" label="Smoking" value={formatSmoking(profile.smoking)} />
        <DetailRow icon="airplane-outline" label="Willing to Relocate" value={formatRelocate(profile.willing_to_relocate)} isLast />
      </ProfileSectionCard>

      {/* Interests */}
      {profile.interests?.length > 0 && (
        <ProfileSectionCard icon="sparkles-outline" title="Interests" delay={480}>
          <InterestChips items={profile.interests.map(formatInterest)} delayBase={510} />
        </ProfileSectionCard>
      )}

      {/* Marriage Plans */}
      <ProfileSectionCard icon="heart-outline" title="Marriage Plans" delay={560}>
        <DetailRow icon="calendar-outline" label="Timeline" value={formatTimeline(profile.marriage_timeline)} />
        <DetailRow icon="people-outline" label="Polygamy" value={formatPolygamy(profile.polygamy_view, profile.gender)} />
        <DetailRow icon="briefcase-outline" label="Wife Working" value={formatWifeWorking(profile.wife_working_view, profile.gender)} />
        <DetailRow icon="home-outline" label="Living Arrangement" value={formatLivingArrangement(profile.living_arrangement, profile.gender)} isLast />
      </ProfileSectionCard>
    </ScrollView>
  );
}

// ─── WhyMatchedCard ────────────────────────────────────────────────
// Wraps a ProfileSectionCard with an additional scale-spring entrance so the
// "why matched" surface feels softer than the rest of the staggered cards.

function WhyMatchedCard({ score, delay }: { score: number; delay: number }) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const scale = useSharedValue(0.95);

  useEffect(() => {
    scale.value = withSpring(1, { damping: 18, stiffness: 170 });
  }, [scale]);

  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const summary = getMatchSummary(score);

  return (
    <Animated.View style={scaleStyle}>
      <ProfileSectionCard
        icon="sparkles-outline"
        title="Why Misaq matched you"
        delay={delay}
        accent={colors.tint}
      >
        <View style={styles.scoreRow}>
          <ScoreCountUp to={score} color={colors.tint} />
          <ThemedText style={[styles.matchSuffix, { color: colors.tint }]}> match</ThemedText>
        </View>
        <ThemedText style={[styles.matchSummary, { color: colors.icon }]}>
          {summary}
        </ThemedText>
      </ProfileSectionCard>
    </Animated.View>
  );
}

// ─── ScoreCountUp ──────────────────────────────────────────────────
// Ticks "0%" → "{score}%" over 1.5 s with cubic-out easing. Drives a
// TextInput's `text` prop via useAnimatedProps — UI-thread updates with no
// per-frame React re-renders. tabular-nums keeps digit widths stable.

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

function ScoreCountUp({ to, color }: { to: number; color: string }) {
  const value = useSharedValue(0);

  useEffect(() => {
    value.value = withTiming(to, { duration: 1500, easing: Easing.out(Easing.cubic) });
  }, [to, value]);

  const animatedProps = useAnimatedProps(() => {
    return { text: `${Math.round(value.value)}%` } as Partial<{ text: string }>;
  });

  return (
    <AnimatedTextInput
      editable={false}
      defaultValue="0%"
      // @ts-expect-error - `text` is a Reanimated-driven prop on TextInput; not in RN typings.
      animatedProps={animatedProps}
      style={[styles.matchScoreBig, styles.scoreInput, { color }]}
    />
  );
}

// ─── PagedPhotoCarousel ────────────────────────────────────────────
// Inline paged carousel with interpolated dot indicators. Uses the same
// dot-grow/dot-fade formula as components/matching/discover-photo-carousel.tsx
// but laid out in-flow (not absolute-fill) so it sits naturally in a ScrollView.

const PHOTO_HEIGHT = 360;
const PHOTO_HORIZONTAL_PADDING = 16;

function Dot({
  index,
  scrollX,
  width,
}: {
  index: number;
  scrollX: SharedValue<number>;
  width: number;
}) {
  const style = useAnimatedStyle(() => {
    const input = [(index - 1) * width, index * width, (index + 1) * width];
    return {
      width: interpolate(scrollX.value, input, [7, 22, 7], Extrapolation.CLAMP),
      opacity: interpolate(scrollX.value, input, [0.45, 1, 0.45], Extrapolation.CLAMP),
    };
  });
  return <Animated.View style={[carouselStyles.dot, style]} />;
}

function PagedPhotoCarousel({ photoUrls }: { photoUrls: string[] }) {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const { width: screenWidth } = useWindowDimensions();
  const photoWidth = screenWidth - PHOTO_HORIZONTAL_PADDING * 2;

  const scrollX = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  if (!photoUrls || photoUrls.length === 0) {
    return (
      <View style={[carouselStyles.placeholder, { backgroundColor: colors.border, width: photoWidth }]}>
        <Ionicons name="person" size={80} color={colors.icon} />
      </View>
    );
  }

  return (
    <View>
      <Animated.ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        decelerationRate="fast"
      >
        {photoUrls.map((uri, i) => (
          <Image
            key={`${uri}-${i}`}
            source={{ uri }}
            style={{
              width: photoWidth,
              height: PHOTO_HEIGHT,
              borderRadius: 16,
              backgroundColor: colors.border,
            }}
            contentFit="cover"
            transition={200}
            cachePolicy="memory-disk"
          />
        ))}
      </Animated.ScrollView>

      {photoUrls.length > 1 && (
        <View style={carouselStyles.dots} pointerEvents="none">
          {photoUrls.map((_, i) => (
            <Dot key={i} index={i} scrollX={scrollX} width={photoWidth} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: PHOTO_HORIZONTAL_PADDING,
    paddingBottom: 32,
  },
  heroBlock: {
    marginTop: 18,
    marginBottom: 14,
  },
  heroNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  heroName: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  heroLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    flexWrap: 'wrap',
  },
  heroLocation: {
    fontSize: 14,
  },
  locFlagWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginLeft: 6,
  },
  locFlagText: {
    fontSize: 11,
    fontWeight: '600',
  },
  heroDetail: {
    marginTop: 4,
    fontSize: 14,
  },
  bioText: {
    fontSize: 15,
    lineHeight: 22,
  },
  matchScoreBig: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 6,
  },
  scoreInput: {
    // TextInput defaults add vertical padding + height — strip them so the
    // animated number sits on the same baseline as the static " match" suffix.
    padding: 0,
    margin: 0,
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
    minWidth: 70,
  },
  matchSuffix: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  matchSummary: {
    fontSize: 14,
    lineHeight: 20,
  },
});

const carouselStyles = StyleSheet.create({
  placeholder: {
    height: PHOTO_HEIGHT,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dots: {
    position: 'absolute',
    bottom: 12,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    height: 7,
    borderRadius: 4,
    backgroundColor: '#FFFFFF', // sits over photography — same as discover carousel
  },
});
