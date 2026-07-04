import React, { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  FadeInDown,
} from 'react-native-reanimated';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { PhotoCarousel } from '@/components/profile/photo-carousel';
import { ProfileSectionCard } from '@/components/profile/profile-section-card';
import { DetailRow } from '@/components/profile/detail-row';
import { InterestChips } from '@/components/profile/interest-chips';
import { Shimmer, ShimmerCircle, ShimmerLine } from '@/components/ui/shimmer';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import { supabase } from '@/lib/supabase';
import {
  getWaliForWard,
  deleteWali,
  resendWaliInvite,
  updateWaliStatus,
  type WaliRecord,
} from '@/lib/wali-service';
import {
  getCachedProfilePayload,
  setCachedProfilePayload,
} from '@/lib/profile-cache';
import type { Profile } from '@/types/profile';
import { parseLocalDate } from '@/lib/date-utils';
import {
  formatBeard,
  formatCountry,
  formatEducation,
  formatEthnicity,
  formatGender,
  formatHeight,
  formatHijab,
  formatInterest,
  formatMaritalStatus,
  formatPracticing,
  formatPrayer,
  formatQuran,
  formatRelocate,
  formatSect,
  formatTimeline,
} from '@/lib/format-profile-values';

function calculateAge(dob: string): number {
  const birth = parseLocalDate(dob);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

export default function ProfileScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const router = useRouter();
  const { user, profile: authProfile, refreshProfile, hasWaliRole, switchRole } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [waliRecord, setWaliRecord] = useState<WaliRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [waliLoading, setWaliLoading] = useState(false);

  const waliStatus = authProfile?.wali_status ?? null;

  // Parallax scroll position — drives the photo carousel translateY/scale.
  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  const photoParallaxStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(scrollY.value, [0, 300], [0, -100], Extrapolation.CLAMP) },
      { scale: interpolate(scrollY.value, [0, 300], [1, 1.1], Extrapolation.CLAMP) },
    ],
  }));

  const reloadWali = useCallback(async () => {
    if (!user) return;
    const record = await getWaliForWard(user.id);
    setWaliRecord(record);
  }, [user]);

  // Stale-while-revalidate: paint cached profile + wali record instantly on
  // focus, then refresh in the background and swap fresh values in place.
  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      let cancelled = false;

      const cached = getCachedProfilePayload(user.id);
      if (cached) {
        setProfile(cached.profile);
        setWaliRecord(cached.waliRecord);
        setLoading(false);
      } else {
        setLoading(true);
      }

      async function load() {
        const [profileRes, waliRecord] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', user!.id).single(),
          getWaliForWard(user!.id),
        ]);
        if (cancelled) return;
        const freshProfile = (profileRes.data as Profile | null) ?? null;
        if (freshProfile) setProfile(freshProfile);
        setWaliRecord(waliRecord);
        setLoading(false);
        if (freshProfile) {
          setCachedProfilePayload(user!.id, { profile: freshProfile, waliRecord });
        }
      }
      load();

      return () => { cancelled = true; };
    }, [user])
  );

  const handleChangeWali = useCallback(() => {
    router.push('/settings/change-wali' as any);
  }, [router]);

  const handleRemoveWali = useCallback(() => {
    Alert.alert(
      'Remove Wali',
      'Are you sure you want to remove your wali?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            if (!user) return;
            setWaliLoading(true);
            try {
              await deleteWali(user.id);
              await refreshProfile();
              setWaliRecord(null);
            } catch (e: any) {
              Alert.alert('Error', e.message || String(e));
            } finally {
              setWaliLoading(false);
            }
          },
        },
      ]
    );
  }, [user, refreshProfile]);

  const handleResendInvite = useCallback(async () => {
    if (!waliRecord?.id) return;
    setWaliLoading(true);
    try {
      await resendWaliInvite(waliRecord.id);
      Alert.alert('Invite Resent', 'A new invite email has been sent to your wali.');
    } catch (e: any) {
      Alert.alert('Error', e.message || String(e));
    } finally {
      setWaliLoading(false);
    }
  }, [waliRecord?.id]);

  const handleResendToDeclined = useCallback(async () => {
    if (!waliRecord?.id) return;
    setWaliLoading(true);
    try {
      await updateWaliStatus(waliRecord.id, 'pending');
      await resendWaliInvite(waliRecord.id);
      await refreshProfile();
      await reloadWali();
      Alert.alert('Invite Resent', 'A new invite has been sent to the same person.');
    } catch (e: any) {
      Alert.alert('Error', e.message || String(e));
    } finally {
      setWaliLoading(false);
    }
  }, [waliRecord?.id, refreshProfile, reloadWali]);

  if (loading) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Header row mock — edit chip · title · gear */}
          <View style={styles.headerRow}>
            <ShimmerLine width={64} height={28} />
            <ShimmerLine width={120} height={22} />
            <ShimmerCircle size={28} />
          </View>
          {/* Photo carousel placeholder */}
          <Shimmer height={280} borderRadius={16} />
          {/* 4 card placeholders mirroring real sections */}
          {[0, 1, 2, 3].map((i) => (
            <ThemedView
              key={i}
              style={[styles.skeletonCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
            >
              <ShimmerLine width="40%" height={16} style={{ marginBottom: 14 }} />
              <ShimmerLine width="90%" height={12} style={{ marginBottom: 10 }} />
              <ShimmerLine width="75%" height={12} />
            </ThemedView>
          ))}
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!profile || !user) {
    return (
      <ThemedView style={styles.centered}>
        <ThemedText>Unable to load profile.</ThemedText>
      </ThemedView>
    );
  }

  const age = profile.date_of_birth ? calculateAge(profile.date_of_birth) : null;
  const location = [profile.city, formatCountry(profile.country)].filter(Boolean).join(', ');
  const hasInterests = (profile.interests?.length ?? 0) > 0;
  const isFemale = profile.gender === 'female';
  const isMale = profile.gender === 'male';

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <Animated.ScrollView
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Top action row — Edit · title · gear (unchanged behaviour) */}
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => router.push('/settings/edit-profile' as any)}
            style={[styles.editButton, { borderColor: colors.tint }]}
          >
            <Ionicons name="pencil" size={16} color={colors.tint} />
            <ThemedText style={[styles.editButtonText, { color: colors.tint }]}>Edit</ThemedText>
          </Pressable>
          <ThemedText type="title" style={styles.headerTitle}>My Profile</ThemedText>
          <Pressable
            onPress={() => router.push('/settings' as any)}
            style={styles.gearButton}
            hitSlop={8}
          >
            <Ionicons name="settings-outline" size={24} color={colors.tint} />
          </Pressable>
        </View>

        {/* Parallax photo carousel — translates and scales as you scroll. */}
        <Animated.View style={photoParallaxStyle}>
          <PhotoCarousel photoUrls={profile.photo_urls ?? []} />
        </Animated.View>

        {/* Hero block — name + verified icon + location + wali pill */}
        <Animated.View
          entering={FadeInDown.delay(0).springify().damping(18).stiffness(170)}
          style={styles.heroBlock}
        >
          <View style={styles.heroNameRow}>
            <ThemedText style={styles.heroName}>
              {profile.full_name}{age !== null ? `, ${age}` : ''}
            </ThemedText>
            {profile.verification_status === 'verified' && (
              <Ionicons name="checkmark-circle" size={22} color={colors.verified} />
            )}
          </View>
          {location && (
            <View style={styles.heroLocationRow}>
              <Ionicons name="location-outline" size={14} color={colors.icon} />
              <ThemedText style={[styles.heroLocation, { color: colors.icon }]}>{location}</ThemedText>
            </View>
          )}
          {waliStatus === 'confirmed' && (
            <View style={[styles.waliPill, { backgroundColor: colors.success }]}>
              <Ionicons name="shield-checkmark" size={12} color={colors.onAccent} />
              <ThemedText style={[styles.waliPillText, { color: colors.onAccent }]}>Wali linked</ThemedText>
            </View>
          )}
          {waliStatus === 'pending' && (
            <View style={[styles.waliPill, { backgroundColor: colors.amber }]}>
              <Ionicons name="time-outline" size={12} color={colors.onAccent} />
              <ThemedText style={[styles.waliPillText, { color: colors.onAccent }]}>Wali pending</ThemedText>
            </View>
          )}
        </Animated.View>

        {/* About Me */}
        {profile.bio && (
          <ProfileSectionCard icon="chatbubble-ellipses-outline" title="About Me" delay={80}>
            <ThemedText style={styles.bioText}>{profile.bio}</ThemedText>
          </ProfileSectionCard>
        )}

        {/* Details */}
        <ProfileSectionCard icon="briefcase-outline" title="Details" delay={160}>
          <DetailRow icon="person-outline" label="Gender" value={formatGender(profile.gender)} />
          <DetailRow icon="school-outline" label="Education" value={formatEducation(profile.education_level, profile.education_other)} />
          <DetailRow icon="briefcase-outline" label="Occupation" value={profile.occupation} />
          <DetailRow icon="heart-outline" label="Marital Status" value={formatMaritalStatus(profile.marital_status)} />
          <DetailRow icon="resize-outline" label="Height" value={formatHeight(profile.height_cm)} />
          <DetailRow icon="flag-outline" label="Ethnicity" value={formatEthnicity(profile.ethnicity, profile.ethnicity_other)} />
          <DetailRow icon="globe-outline" label="Country" value={formatCountry(profile.country)} />
          <DetailRow icon="location-outline" label="City" value={profile.city} isLast />
        </ProfileSectionCard>

        {/* Religious Info */}
        <ProfileSectionCard icon="book-outline" title="Religious Info" delay={240}>
          <DetailRow icon="star-outline" label="Sect" value={formatSect(profile.sect)} />
          <DetailRow icon="flame-outline" label="Practicing" value={formatPracticing(profile.practicing_level)} />
          <DetailRow icon="time-outline" label="Prayer" value={formatPrayer(profile.prayer_frequency)} />
          <DetailRow icon="book-outline" label="Quran" value={formatQuran(profile.quran_reading_level)} />
          {isFemale && (
            <DetailRow icon="eye-outline" label="Hijab" value={formatHijab(profile.wears_hijab)} isLast />
          )}
          {isMale && (
            <DetailRow icon="cut-outline" label="Beard" value={formatBeard(profile.beard_style)} isLast />
          )}
        </ProfileSectionCard>

        {/* Interests */}
        {hasInterests && (
          <ProfileSectionCard icon="sparkles-outline" title="Interests" delay={320}>
            <InterestChips items={profile.interests.map(formatInterest)} delayBase={350} />
          </ProfileSectionCard>
        )}

        {/* Looking For */}
        <ProfileSectionCard icon="heart-outline" title="Looking For" delay={400}>
          <DetailRow icon="calendar-outline" label="Timeline" value={formatTimeline(profile.marriage_timeline)} />
          <DetailRow icon="home-outline" label="Relocation" value={formatRelocate(profile.willing_to_relocate)} isLast />
        </ProfileSectionCard>

        {/* Wali / Guardian — full state machine preserved verbatim inside the new card wrapper. */}
        <ProfileSectionCard icon="shield-checkmark-outline" title="Wali / Guardian" delay={480}>
          {waliStatus === 'confirmed' && (
            <>
              <View style={styles.waliRow}>
                <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                <ThemedText style={styles.waliText}>
                  {waliRecord?.name ?? 'Wali'} ({waliRecord?.relationship ?? 'Guardian'})
                </ThemedText>
              </View>
              {waliRecord?.email && (
                <ThemedText style={[styles.waliEmail, { color: colors.icon }]}>
                  {waliRecord.email}
                </ThemedText>
              )}
              <Pressable
                onPress={handleChangeWali}
                disabled={waliLoading}
                style={[styles.waliButton, { borderColor: colors.icon }]}
              >
                <ThemedText style={[styles.waliButtonText, { color: colors.icon }]}>
                  {waliLoading ? 'Please wait...' : 'Change Wali'}
                </ThemedText>
              </Pressable>
            </>
          )}

          {waliStatus === 'pending' && (
            <>
              <View style={styles.waliRow}>
                <Ionicons name="time" size={20} color={colors.icon} />
                <ThemedText style={styles.waliText}>
                  {waliRecord?.name ?? 'Wali'} ({waliRecord?.relationship ?? 'Guardian'}) — Invite Pending
                </ThemedText>
              </View>
              {waliRecord?.email && (
                <ThemedText style={[styles.waliEmail, { color: colors.icon }]}>
                  {waliRecord.email}
                </ThemedText>
              )}
              <Pressable
                onPress={handleResendInvite}
                disabled={waliLoading}
                style={[styles.waliButton, { borderColor: colors.tint }]}
              >
                <ThemedText style={[styles.waliButtonText, { color: colors.tint }]}>
                  {waliLoading ? 'Sending...' : 'Resend Invite'}
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={() => router.push('/wali-setup' as any)}
                style={[styles.waliButton, { borderColor: colors.tint }]}
              >
                <ThemedText style={[styles.waliButtonText, { color: colors.tint }]}>Edit Wali Info</ThemedText>
              </Pressable>
              <Pressable
                onPress={handleRemoveWali}
                disabled={waliLoading}
                style={[styles.waliButton, { borderColor: colors.error }]}
              >
                <ThemedText style={[styles.waliButtonText, { color: colors.error }]}>Remove Wali</ThemedText>
              </Pressable>
            </>
          )}

          {waliStatus === 'needs_support' && (
            <>
              <View style={styles.waliRow}>
                <Ionicons name="hourglass-outline" size={20} color={colors.icon} />
                <ThemedText style={styles.waliText}>Awaiting Support</ThemedText>
              </View>
              <Pressable
                onPress={() => Linking.openURL('mailto:support@zafaf.app?subject=Wali%20Support%20Request')}
                style={[styles.waliButton, { borderColor: colors.tint }]}
              >
                <ThemedText style={[styles.waliButtonText, { color: colors.tint }]}>Contact Support</ThemedText>
              </Pressable>
              <Pressable
                onPress={handleChangeWali}
                disabled={waliLoading}
                style={[styles.waliButton, { borderColor: colors.tint }]}
              >
                <ThemedText style={[styles.waliButtonText, { color: colors.tint }]}>
                  {waliLoading ? 'Please wait...' : 'Add a Wali Instead'}
                </ThemedText>
              </Pressable>
            </>
          )}

          {waliStatus === 'declined' && (
            <>
              <View style={styles.waliRow}>
                <Ionicons name="close-circle-outline" size={20} color={colors.error} />
                <ThemedText style={styles.waliText}>
                  {waliRecord?.name ?? 'Wali'} declined your invitation
                </ThemedText>
              </View>
              <Pressable
                onPress={handleChangeWali}
                disabled={waliLoading}
                style={[styles.waliButton, { borderColor: colors.tint }]}
              >
                <ThemedText style={[styles.waliButtonText, { color: colors.tint }]}>
                  {waliLoading ? 'Please wait...' : 'Invite New Wali'}
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={handleResendToDeclined}
                disabled={waliLoading}
                style={[styles.waliButton, { borderColor: colors.icon }]}
              >
                <ThemedText style={[styles.waliButtonText, { color: colors.icon }]}>
                  {waliLoading ? 'Sending...' : 'Resend to Same Person'}
                </ThemedText>
              </Pressable>
            </>
          )}

          {waliStatus === null && (
            <>
              <ThemedText style={[styles.waliText, { color: colors.icon }]}>No wali added yet</ThemedText>
              <Pressable
                onPress={() => router.push('/wali-setup' as any)}
                style={[styles.waliButton, { borderColor: colors.tint }]}
              >
                <ThemedText style={[styles.waliButtonText, { color: colors.tint }]}>Add Your Wali</ThemedText>
              </Pressable>
            </>
          )}
        </ProfileSectionCard>

        {/* Account — Switch Role only when this user also has a wali identity */}
        {hasWaliRole && (
          <ProfileSectionCard icon="swap-horizontal-outline" title="Account" delay={560}>
            <Pressable
              onPress={() => switchRole()}
              style={[styles.accountButton, { borderColor: colors.tint }]}
            >
              <Ionicons name="swap-horizontal" size={20} color={colors.tint} />
              <ThemedText style={[styles.accountButtonText, { color: colors.tint }]}>
                Switch to Wali Dashboard
              </ThemedText>
            </Pressable>
          </ProfileSectionCard>
        )}
      </Animated.ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
  },
  gearButton: {
    padding: 4,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  editButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  // Skeleton-only card — kept for the loading state
  skeletonCard: {
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
  },
  // Hero block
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
  },
  heroLocation: {
    fontSize: 14,
  },
  waliPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    marginTop: 10,
  },
  waliPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  bioText: {
    fontSize: 15,
    lineHeight: 22,
  },
  // Wali state machine — existing styles preserved
  waliRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  waliText: {
    fontSize: 15,
    flex: 1,
  },
  waliEmail: {
    fontSize: 13,
    marginTop: 4,
    marginLeft: 28,
  },
  waliButton: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 12,
  },
  waliButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  accountButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  accountButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
