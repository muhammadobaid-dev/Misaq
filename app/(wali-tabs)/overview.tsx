import React, { useCallback, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { EmptyState } from '@/components/ui/empty-state';
import { ShimmerCircle, ShimmerLine } from '@/components/ui/shimmer';
import { PressableScale } from '@/components/ui/pressable-scale';
import { ProfileSectionCard } from '@/components/profile/profile-section-card';
import { DetailRow } from '@/components/profile/detail-row';
import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useAuth } from '@/contexts/auth';
import {
  getWaliInfo,
  getWardActiveMatch,
  getOrCreateWaliChannel,
  getOtherWali,
  getCachedWaliOverview,
  setCachedWaliOverview,
  type WaliDashboardData,
  type ActiveMatchData,
} from '@/lib/wali-dashboard-service';
import { parseLocalDate } from '@/lib/date-utils';
import {
  formatCountry,
  formatEducation,
  formatPracticing,
  formatSect,
} from '@/lib/format-profile-values';

function calculateAge(dob: string): number {
  const birth = parseLocalDate(dob);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

export default function WaliOverviewScreen() {
  const colorScheme = useColorScheme() ?? 'light';
  const colors = Colors[colorScheme];
  const router = useRouter();
  const { user, waliRecord: authWaliRecord } = useAuth();

  const [dashboardData, setDashboardData] = useState<WaliDashboardData | null>(null);
  const [activeMatch, setActiveMatch] = useState<ActiveMatchData | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [hasOtherWali, setHasOtherWali] = useState(false);

  // Stale-while-revalidate: paint cached dashboard + active match + other-wali
  // flag instantly on focus, then refresh in the background. The previously-
  // serial waliInfo→activeMatch→otherWali chain is now parallelized — info and
  // match fetch concurrently, and otherWali kicks off as soon as match resolves.
  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      let cancelled = false;

      const cached = getCachedWaliOverview(user.id);
      if (cached) {
        setDashboardData(cached.dashboardData);
        setActiveMatch(cached.activeMatch);
        setHasOtherWali(cached.hasOtherWali);
        setLoading(false);
      } else {
        setLoading(true);
      }

      async function load() {
        const [info, match] = await Promise.all([
          getWaliInfo(user!.id),
          getWardActiveMatch(user!.id),
        ]);
        if (cancelled) return;
        setDashboardData(info);
        setActiveMatch(match);

        let otherWaliFlag = false;
        if (match) {
          const otherWali = await getOtherWali(match.taarufConversation.id, user!.id);
          if (cancelled) return;
          otherWaliFlag = !!otherWali;
          setHasOtherWali(otherWaliFlag);
        } else {
          setHasOtherWali(false);
        }
        setLoading(false);
        if (info) {
          setCachedWaliOverview(user!.id, {
            dashboardData: info,
            activeMatch: match,
            hasOtherWali: otherWaliFlag,
          });
        }
      }
      load();

      return () => { cancelled = true; };
    }, [user])
  );

  const handleViewConversation = useCallback(() => {
    if (!activeMatch || !dashboardData) return;
    router.push({
      pathname: '/wali-chat/readonly/[conversationId]',
      params: {
        conversationId: activeMatch.taarufConversation.id,
        wardName: dashboardData.wardProfile.full_name ?? 'Ward',
        matchName: activeMatch.matchProfile.full_name ?? 'Match',
        wardId: dashboardData.wardProfile.id,
      },
    } as any);
  }, [activeMatch, dashboardData, router]);

  const handleViewMatchProfile = useCallback(() => {
    if (!activeMatch) return;
    router.push({
      pathname: '/wali-match-profile',
      params: {
        matchUserId: activeMatch.matchProfile.id,
        score: String(activeMatch.compatibilityScore),
      },
    } as any);
  }, [activeMatch, router]);

  const handleMessageWard = useCallback(async () => {
    if (!activeMatch || !dashboardData || !user || actionLoading) return;
    setActionLoading(true);
    try {
      const channel = await getOrCreateWaliChannel(
        activeMatch.taarufConversation.id,
        'wali_ward',
        user.id,
        dashboardData.wardProfile.id
      );
      if (channel) {
        router.push({
          pathname: '/wali-chat/[conversationId]',
          params: {
            conversationId: channel.id,
            otherName: dashboardData.wardProfile.full_name ?? 'Ward',
            otherRelation: 'Your Ward',
            channelType: 'wali_ward',
          },
        } as any);
      }
    } finally {
      setActionLoading(false);
    }
  }, [activeMatch, dashboardData, user, actionLoading, router]);

  const handleMessageMatch = useCallback(async () => {
    if (!activeMatch || !user || actionLoading) return;
    setActionLoading(true);
    try {
      const channel = await getOrCreateWaliChannel(
        activeMatch.taarufConversation.id,
        'wali_match',
        user.id,
        activeMatch.matchProfile.id
      );
      if (channel) {
        router.push({
          pathname: '/wali-chat/[conversationId]',
          params: {
            conversationId: channel.id,
            otherName: activeMatch.matchProfile.full_name ?? 'Match',
            otherRelation: 'Match',
            channelType: 'wali_match',
          },
        } as any);
      }
    } finally {
      setActionLoading(false);
    }
  }, [activeMatch, user, actionLoading, router]);

  const handleMessageOtherWali = useCallback(async () => {
    if (!activeMatch || !user || actionLoading) return;
    setActionLoading(true);
    try {
      const otherWali = await getOtherWali(activeMatch.taarufConversation.id, user.id);
      if (!otherWali) {
        setActionLoading(false);
        return;
      }
      const channel = await getOrCreateWaliChannel(
        activeMatch.taarufConversation.id,
        'wali_wali',
        user.id,
        otherWali.waliAuthUserId
      );
      if (channel) {
        router.push({
          pathname: '/wali-chat/[conversationId]',
          params: {
            conversationId: channel.id,
            otherName: otherWali.name,
            otherRelation: 'Other Guardian',
            channelType: 'wali_wali',
          },
        } as any);
      }
    } finally {
      setActionLoading(false);
    }
  }, [activeMatch, user, actionLoading, router]);

  if (loading) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Header row mock */}
          <View style={styles.headerRow}>
            <ShimmerCircle size={40} />
            <View style={styles.skeletonHeaderInfo}>
              <ShimmerLine width="70%" height={20} />
              <ShimmerLine width="40%" height={12} />
            </View>
          </View>
          {/* Ward card mock */}
          <ThemedView style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
            <View style={styles.wardRow}>
              <ShimmerCircle size={60} />
              <View style={styles.skeletonWardInfo}>
                <ShimmerLine width="60%" height={18} />
                <ShimmerLine width="40%" height={14} />
                <ShimmerLine width={90} height={20} style={{ borderRadius: 12 }} />
              </View>
            </View>
          </ThemedView>
          {/* Match card mock */}
          <ThemedView style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
            <ShimmerLine width="40%" height={16} style={{ marginBottom: 12 }} />
            <View style={styles.matchRow}>
              <ShimmerCircle size={56} />
              <View style={styles.skeletonWardInfo}>
                <ShimmerLine width="60%" height={15} />
                <ShimmerLine width="40%" height={13} />
                <ShimmerLine width={80} height={18} style={{ borderRadius: 10 }} />
              </View>
            </View>
          </ThemedView>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!dashboardData) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <ThemedView style={styles.centered}>
          <ThemedText>Unable to load dashboard.</ThemedText>
        </ThemedView>
      </SafeAreaView>
    );
  }

  const { wardProfile } = dashboardData;
  const wardAge = wardProfile.date_of_birth ? calculateAge(wardProfile.date_of_birth) : null;
  const waliName = authWaliRecord?.name ?? 'Guardian';
  const wardFirstName = wardProfile.full_name?.split(' ')[0] ?? 'Ward';
  const matchFirstName = activeMatch?.matchProfile.full_name?.split(' ')[0] ?? 'Match';

  // Compatibility badge
  const matchScore = activeMatch?.compatibilityScore ?? 0;
  const badgeLabel = matchScore >= 85 ? 'Excellent' : matchScore >= 70 ? 'Great' : matchScore >= 50 ? 'Good' : 'Match';

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header with wali avatar */}
        <View style={styles.headerRow}>
          {authWaliRecord?.photo_url ? (
            <Image source={{ uri: authWaliRecord.photo_url }} style={styles.waliAvatar} contentFit="cover" />
          ) : (
            <View style={[styles.waliAvatarPlaceholder, { backgroundColor: colors.tint }]}>
              <Ionicons name="person" size={18} color={colors.onAccent} />
            </View>
          )}
          <View style={styles.headerInfo}>
            <ThemedText type="title" style={styles.greeting}>
              Assalamu Alaikum, {waliName}
            </ThemedText>
            {authWaliRecord?.wali_verification_status === 'verified' && (
              <View style={styles.verifiedBadge}>
                <Ionicons name="checkmark-circle" size={14} color={colors.verified} />
                <ThemedText style={[styles.verifiedText, { color: colors.verified }]}>Verified Guardian</ThemedText>
              </View>
            )}
          </View>
        </View>
        <ThemedText style={[styles.subtitle, { color: colors.icon }]}>
          Guardian for {wardProfile.full_name ?? 'your ward'}
        </ThemedText>

        {/* Ward Info Card */}
        <ProfileSectionCard icon="person-outline" title="Your Ward" delay={0}>
          <View style={styles.wardRow}>
            {wardProfile.photo_urls?.[0] ? (
              <View style={[
                styles.wardPhotoWrap,
                wardProfile.verification_status === 'verified' && { borderColor: colors.verified, borderWidth: 2 },
              ]}>
                <Image source={{ uri: wardProfile.photo_urls[0] }} style={styles.wardPhoto} contentFit="cover" />
              </View>
            ) : (
              <View style={[styles.wardPhotoPlaceholder, { backgroundColor: colors.tint }]}>
                <ThemedText style={[styles.wardPhotoInitial, { color: colors.onAccent }]}>
                  {(wardProfile.full_name ?? '?')[0].toUpperCase()}
                </ThemedText>
              </View>
            )}
            <View style={styles.wardInfo}>
              <ThemedText type="defaultSemiBold" style={styles.wardName}>
                {wardProfile.full_name}{wardAge ? `, ${wardAge}` : ''}
              </ThemedText>
              {(wardProfile.city || wardProfile.country) && (
                <ThemedText style={[styles.wardDetail, { color: colors.icon }]}>
                  {[wardProfile.city, formatCountry(wardProfile.country)].filter(Boolean).join(', ')}
                </ThemedText>
              )}
            </View>
          </View>

          {/* Status pill row */}
          <View style={styles.statusPills}>
            {wardProfile.verification_status === 'verified' ? (
              <View style={[styles.statusPill, { backgroundColor: colors.success + '15', borderColor: colors.success + '33' }]}>
                <Ionicons name="checkmark-circle" size={12} color={colors.success} />
                <ThemedText style={[styles.statusPillText, { color: colors.success }]}>Verified</ThemedText>
              </View>
            ) : (
              <View style={[styles.statusPill, { backgroundColor: colors.amber + '15', borderColor: colors.amber + '33' }]}>
                <Ionicons name="time-outline" size={12} color={colors.amber} />
                <ThemedText style={[styles.statusPillText, { color: colors.amber }]}>Pending verification</ThemedText>
              </View>
            )}
            <View style={[styles.statusPill, { backgroundColor: colors.success + '15', borderColor: colors.success + '33' }]}>
              <Ionicons name="shield-checkmark" size={12} color={colors.success} />
              <ThemedText style={[styles.statusPillText, { color: colors.success }]}>Wali confirmed</ThemedText>
            </View>
            <View style={[
              styles.statusPill,
              activeMatch
                ? { backgroundColor: colors.tint + '15', borderColor: colors.tint + '33' }
                : { backgroundColor: colors.border, borderColor: colors.border },
            ]}>
              <Ionicons name={activeMatch ? 'heart' : 'pause-circle-outline'} size={12} color={activeMatch ? colors.tint : colors.icon} />
              <ThemedText style={[styles.statusPillText, { color: activeMatch ? colors.tint : colors.icon }]}>
                {activeMatch ? "In ta'aruf" : 'No active match'}
              </ThemedText>
            </View>
          </View>

          {/* Ward action — only Message Ward; "View Profile" route doesn't exist yet (hidden). */}
          {activeMatch && (
            <View style={styles.cardActions}>
              <PressableScale
                onPress={handleMessageWard}
                disabled={actionLoading}
                style={[styles.cardActionBtn, { backgroundColor: colors.tint }]}
                hapticStyle="medium"
                scaleTo={0.97}
              >
                <Ionicons name="chatbubble-outline" size={16} color={colors.onAccent} />
                <ThemedText style={[styles.cardActionText, { color: colors.onAccent }]}>
                  Message {wardFirstName}
                </ThemedText>
              </PressableScale>
            </View>
          )}
        </ProfileSectionCard>

        {/* Active Match — full match card */}
        {activeMatch ? (
          <>
            <ProfileSectionCard icon="heart-outline" title="Current Match" delay={80}>
              <View style={styles.matchRow}>
                {activeMatch.matchProfile.photo_urls?.[0] ? (
                  <Image source={{ uri: activeMatch.matchProfile.photo_urls[0] }} style={styles.matchPhoto} contentFit="cover" />
                ) : (
                  <View style={[styles.matchPhotoPlaceholder, { backgroundColor: colors.tint }]}>
                    <ThemedText style={[styles.matchPhotoInitial, { color: colors.onAccent }]}>
                      {(activeMatch.matchProfile.full_name ?? '?')[0].toUpperCase()}
                    </ThemedText>
                  </View>
                )}
                <View style={styles.matchInfo}>
                  <ThemedText type="defaultSemiBold" style={styles.matchName}>
                    {activeMatch.matchProfile.full_name}
                    {activeMatch.matchProfile.date_of_birth
                      ? `, ${calculateAge(activeMatch.matchProfile.date_of_birth)}`
                      : ''}
                  </ThemedText>
                  {(activeMatch.matchProfile.city || activeMatch.matchProfile.country) && (
                    <ThemedText style={[styles.matchDetail, { color: colors.icon }]}>
                      {[activeMatch.matchProfile.city, formatCountry(activeMatch.matchProfile.country)].filter(Boolean).join(', ')}
                    </ThemedText>
                  )}
                  <View style={[styles.compatChip, { backgroundColor: colors.tint }]}>
                    <Ionicons name="sparkles" size={11} color={colors.onAccent} />
                    <ThemedText style={[styles.compatText, { color: colors.onAccent }]}>
                      {matchScore}% Compatible · {badgeLabel}
                    </ThemedText>
                  </View>
                </View>
              </View>

              {/* 4 key formatted detail rows */}
              <View style={styles.matchDetails}>
                <DetailRow
                  icon="school-outline"
                  label="Education"
                  value={formatEducation(activeMatch.matchProfile.education_level, activeMatch.matchProfile.education_other)}
                />
                <DetailRow
                  icon="briefcase-outline"
                  label="Occupation"
                  value={activeMatch.matchProfile.occupation}
                />
                <DetailRow
                  icon="star-outline"
                  label="Sect"
                  value={formatSect(activeMatch.matchProfile.sect)}
                />
                <DetailRow
                  icon="flame-outline"
                  label="Practicing"
                  value={formatPracticing(activeMatch.matchProfile.practicing_level)}
                  isLast
                />
              </View>

              {/* Action buttons */}
              <View style={styles.cardActions}>
                <PressableScale
                  onPress={handleViewMatchProfile}
                  style={[styles.cardActionBtn, styles.cardActionOutline, { borderColor: colors.border }]}
                  hapticStyle="light"
                  scaleTo={0.97}
                >
                  <Ionicons name="person-outline" size={16} color={colors.tint} />
                  <ThemedText style={[styles.cardActionText, { color: colors.tint }]}>View Profile</ThemedText>
                </PressableScale>
                <PressableScale
                  onPress={handleViewConversation}
                  style={[styles.cardActionBtn, { backgroundColor: colors.tint }]}
                  hapticStyle="medium"
                  scaleTo={0.97}
                >
                  <Ionicons name="eye-outline" size={16} color={colors.onAccent} />
                  <ThemedText style={[styles.cardActionText, { color: colors.onAccent }]}>View Conversation</ThemedText>
                </PressableScale>
              </View>
            </ProfileSectionCard>

            {/* Quick Actions */}
            <ThemedText type="defaultSemiBold" style={styles.sectionTitle}>Quick Actions</ThemedText>
            <Pressable
              onPress={() => setShowActionsModal(true)}
              style={[styles.quickActionsButton, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
            >
              <Ionicons name="chatbubbles-outline" size={20} color={colors.tint} />
              <ThemedText type="defaultSemiBold" style={[styles.quickActionsText, { color: colors.tint }]}>
                Message Someone
              </ThemedText>
              <Ionicons name="chevron-forward" size={18} color={colors.icon} />
            </Pressable>

            {/* Quick Actions Modal */}
            <Modal
              visible={showActionsModal}
              transparent
              animationType="slide"
              onRequestClose={() => setShowActionsModal(false)}
            >
              <Pressable style={styles.modalOverlay} onPress={() => setShowActionsModal(false)}>
                <Pressable
                  style={[styles.modalCard, { backgroundColor: colors.background }]}
                  onPress={(e) => e.stopPropagation()}
                >
                  <View style={[styles.modalHandle, { backgroundColor: colors.border }]} />
                  <ThemedText type="subtitle" style={styles.modalTitle}>Quick Actions</ThemedText>

                  <Pressable
                    style={styles.modalOption}
                    disabled={actionLoading}
                    onPress={() => { setShowActionsModal(false); handleMessageWard(); }}
                  >
                    <View style={[styles.modalIconCircle, { backgroundColor: colors.tint + '15' }]}>
                      <Ionicons name="chatbubble-outline" size={20} color={colors.tint} />
                    </View>
                    <View style={styles.modalOptionInfo}>
                      <ThemedText type="defaultSemiBold">Message {wardFirstName}</ThemedText>
                      <ThemedText style={[styles.modalOptionSub, { color: colors.icon }]}>Your Ward</ThemedText>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.icon} />
                  </Pressable>

                  <Pressable
                    style={styles.modalOption}
                    disabled={actionLoading}
                    onPress={() => { setShowActionsModal(false); handleMessageMatch(); }}
                  >
                    <View style={[styles.modalIconCircle, { backgroundColor: colors.tint + '15' }]}>
                      <Ionicons name="person-outline" size={20} color={colors.tint} />
                    </View>
                    <View style={styles.modalOptionInfo}>
                      <ThemedText type="defaultSemiBold">Message {matchFirstName}</ThemedText>
                      <ThemedText style={[styles.modalOptionSub, { color: colors.icon }]}>Match</ThemedText>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.icon} />
                  </Pressable>

                  {hasOtherWali && (
                    <Pressable
                      style={styles.modalOption}
                      disabled={actionLoading}
                      onPress={() => { setShowActionsModal(false); handleMessageOtherWali(); }}
                    >
                      <View style={[styles.modalIconCircle, { backgroundColor: colors.tint + '15' }]}>
                        <Ionicons name="people-outline" size={20} color={colors.tint} />
                      </View>
                      <View style={styles.modalOptionInfo}>
                        <ThemedText type="defaultSemiBold">Other Guardian</ThemedText>
                        <ThemedText style={[styles.modalOptionSub, { color: colors.icon }]}>{"Match's Family"}</ThemedText>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.icon} />
                    </Pressable>
                  )}
                </Pressable>
              </Pressable>
            </Modal>
          </>
        ) : (
          /* No Match State */
          <ThemedView style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
            <EmptyState
              lottieSource={require('@/assets/animations/searching.json')}
              title="Waiting for a Match"
              subtitle={"Your ward doesn't have an active match yet. When AI finds a compatible match In sha Allah, you'll see their details here."}
            />
          </ThemedView>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  scrollContent: { padding: 16, paddingBottom: 32 },

  // Header
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  waliAvatar: { width: 40, height: 40, borderRadius: 20 },
  waliAvatarPlaceholder: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerInfo: { marginLeft: 12, flex: 1 },
  greeting: { marginBottom: 2 },
  verifiedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  verifiedText: { fontSize: 13, fontWeight: '600' },
  subtitle: { fontSize: 15, marginBottom: 20 },

  card: { borderRadius: 12, padding: 16, marginBottom: 16, borderWidth: 1, boxShadow: '0 2px 8px rgba(0,0,0,0.05)' },
  cardTitle: { marginBottom: 12 },
  sectionTitle: { marginTop: 8, marginBottom: 12, fontSize: 17 },

  // Ward info
  wardRow: { flexDirection: 'row', alignItems: 'center' },
  wardPhoto: { width: 60, height: 60, borderRadius: 30 },
  wardPhotoWrap: { borderRadius: 30, overflow: 'hidden' },
  wardPhotoPlaceholder: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  wardPhotoInitial: { fontSize: 22, fontWeight: '700' },
  wardInfo: { marginLeft: 14, flex: 1 },
  wardName: { fontSize: 18 },
  wardDetail: { marginTop: 2, fontSize: 14 },

  // Status pill row (ward card)
  statusPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
  },
  statusPillText: { fontSize: 12, fontWeight: '600' },

  // Match card
  matchRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  matchPhoto: { width: 56, height: 56, borderRadius: 28 },
  matchPhotoPlaceholder: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  matchPhotoInitial: { fontSize: 20, fontWeight: '700' },
  matchInfo: { marginLeft: 12, flex: 1 },
  matchName: { fontSize: 15 },
  matchDetail: { marginTop: 2, fontSize: 13 },
  matchDetails: { marginBottom: 14 },
  compatChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    alignSelf: 'flex-start',
  },
  compatText: { fontSize: 12, fontWeight: '600' },

  // Card action buttons (ward + match cards)
  cardActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cardActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  cardActionOutline: { borderWidth: 1 },
  cardActionText: { fontSize: 13, fontWeight: '600' },

  // Quick Actions button
  quickActionsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  quickActionsText: { flex: 1, fontSize: 15 },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 36 },
  modalHandle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  modalTitle: { marginBottom: 16 },
  modalOption: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 12 },
  modalIconCircle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  modalOptionInfo: { flex: 1 },
  modalOptionSub: { fontSize: 13, marginTop: 1 },

  // Skeleton layout helpers
  skeletonHeaderInfo: { marginLeft: 12, flex: 1, gap: 6 },
  skeletonWardInfo: { marginLeft: 14, flex: 1, gap: 8 },
});
