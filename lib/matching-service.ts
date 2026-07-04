import { supabase } from './supabase';
import { createConversation } from './chat-service';
import { sendNotification } from './notification-service';
import { getBlockedUserIds, submitReport } from './report-service';
import type { Profile } from '@/types/profile';
import type { MatchResult } from '@/types/matching';
import { parseLocalDate } from '@/lib/date-utils';

// ─── Constants ──────────────────────────────────────────────────────

const RELIGIOUSNESS_LEVELS = [
  'very_practicing',
  'moderately_practicing',
  'somewhat_practicing',
  'not_very_practicing',
] as const;

const MARRIAGE_TIMELINE_LEVELS = [
  'asap',
  'within_6_months',
  'within_1_year',
  '1_2_years',
  'no_rush',
] as const;

const DEFAULT_AGE_GRACE_YEARS = 2;
const MAX_CANDIDATES = 50;

// ─── Adaptive Weights ──────────────────────────────────────────────

type ScoringWeights = {
  religiousness: number;
  ethnicity: number;
  location: number;
  timeline: number;
  interests: number;
  ageGraceYears: number;
};

const DEFAULT_WEIGHTS: ScoringWeights = {
  religiousness: 25,
  ethnicity: 15,
  location: 15,
  timeline: 15,
  interests: 10,
  ageGraceYears: DEFAULT_AGE_GRACE_YEARS,
};

// ─── Utility ────────────────────────────────────────────────────────

function calculateAge(dob: string): number {
  const birth = parseLocalDate(dob);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

// ─── Hard Filters ───────────────────────────────────────────────────

function passesHardFilters(user: Profile, candidate: Profile, ageGrace = DEFAULT_AGE_GRACE_YEARS): boolean {
  // Age filter
  if (candidate.date_of_birth && user.pref_age_min != null && user.pref_age_max != null) {
    const candidateAge = calculateAge(candidate.date_of_birth);
    const minAge = user.pref_age_min - ageGrace;
    const maxAge = user.pref_age_max + ageGrace;
    if (candidateAge < minAge || candidateAge > maxAge) return false;
  }

  // Sect filter
  if (user.pref_sect && user.pref_sect !== 'any') {
    if (candidate.sect !== user.pref_sect) return false;
  }

  return true;
}

// ─── Scoring Functions ──────────────────────────────────────────────

function scoreReligiousness(prefReligiousness: string | null, candidateLevel: string | null, maxScore = 25): number {
  if (!prefReligiousness || prefReligiousness === 'any') return Math.round(maxScore * 0.6);
  if (!candidateLevel) return Math.round(maxScore * 0.32);

  const prefIndex = RELIGIOUSNESS_LEVELS.indexOf(prefReligiousness as any);
  const candIndex = RELIGIOUSNESS_LEVELS.indexOf(candidateLevel as any);
  if (prefIndex === -1 || candIndex === -1) return Math.round(maxScore * 0.32);

  const distance = Math.abs(prefIndex - candIndex);
  if (distance === 0) return maxScore;
  if (distance === 1) return Math.round(maxScore * 0.6);
  if (distance === 2) return Math.round(maxScore * 0.32);
  return 0;
}

function scoreEthnicity(prefEthnicities: string[], candidateEthnicity: string | null): number {
  if (!prefEthnicities || prefEthnicities.length === 0) return 15;
  if (prefEthnicities.includes('any')) return 15;
  if (!candidateEthnicity) return 0;
  return prefEthnicities.includes(candidateEthnicity) ? 15 : 0;
}

function scoreLocation(
  prefLocation: string | null,
  prefCountry: string | null,
  userCountry: string | null,
  candidateCountry: string | null,
  maxScore = 15,
): number {
  if (!prefLocation || prefLocation === 'anywhere' || prefLocation === 'willing_to_relocate') return maxScore;

  if (prefLocation === 'same_country' || prefLocation === 'same_city') {
    return userCountry && candidateCountry && userCountry === candidateCountry ? maxScore : 0;
  }

  if (prefLocation === 'specific_country') {
    return prefCountry && candidateCountry && prefCountry === candidateCountry ? maxScore : 0;
  }

  return maxScore; // unknown preference, give full score
}

function scoreMarriageTimeline(userTimeline: string | null, candidateTimeline: string | null): number {
  if (!userTimeline || !candidateTimeline) return 8;

  const userIndex = MARRIAGE_TIMELINE_LEVELS.indexOf(userTimeline as any);
  const candIndex = MARRIAGE_TIMELINE_LEVELS.indexOf(candidateTimeline as any);
  if (userIndex === -1 || candIndex === -1) return 8;

  const distance = Math.abs(userIndex - candIndex);
  if (distance === 0) return 15;
  if (distance === 1) return 10;
  if (distance === 2) return 5;
  return 0;
}

function scoreInterests(userInterests: string[], candidateInterests: string[]): number {
  if (!userInterests?.length || !candidateInterests?.length) return 0;
  const shared = userInterests.filter((i) => candidateInterests.includes(i)).length;
  return Math.min(shared * 2, 10);
}

function scoreMutualPreference(user: Profile, candidate: Profile): number {
  let score = 0;

  // Does candidate's pref age range include user's age?
  if (user.date_of_birth && candidate.pref_age_min != null && candidate.pref_age_max != null) {
    const userAge = calculateAge(user.date_of_birth);
    if (userAge >= candidate.pref_age_min - DEFAULT_AGE_GRACE_YEARS &&
        userAge <= candidate.pref_age_max + DEFAULT_AGE_GRACE_YEARS) {
      score += 5;
    }
  }

  // Does candidate's pref ethnicity include user's ethnicity?
  if (candidate.pref_ethnicities?.includes('any') ||
      (user.ethnicity && candidate.pref_ethnicities?.includes(user.ethnicity))) {
    score += 5;
  }

  // Does candidate's pref sect match user's sect?
  if (!candidate.pref_sect || candidate.pref_sect === 'any' ||
      candidate.pref_sect === user.sect) {
    score += 5;
  }

  // Does candidate's pref religiousness match user's practicing level?
  if (!candidate.pref_religiousness || candidate.pref_religiousness === 'any') {
    score += 5;
  } else if (user.practicing_level) {
    const prefIndex = RELIGIOUSNESS_LEVELS.indexOf(candidate.pref_religiousness as any);
    const userIndex = RELIGIOUSNESS_LEVELS.indexOf(user.practicing_level as any);
    if (prefIndex !== -1 && userIndex !== -1 && Math.abs(prefIndex - userIndex) <= 1) {
      score += 5;
    }
  }

  return score;
}

// ─── Main Scoring ───────────────────────────────────────────────────

function scoreCandidate(user: Profile, candidate: Profile, weights = DEFAULT_WEIGHTS): number {
  return (
    scoreReligiousness(user.pref_religiousness, candidate.practicing_level, weights.religiousness) +
    scoreEthnicity(user.pref_ethnicities, candidate.ethnicity) +
    scoreLocation(user.pref_location, user.pref_country, user.country, candidate.country, weights.location) +
    scoreMarriageTimeline(user.marriage_timeline, candidate.marriage_timeline) +
    scoreInterests(user.interests, candidate.interests) +
    scoreMutualPreference(user, candidate)
  );
}

// ─── Feedback-Driven Adjustments ────────────────────────────────────

async function getRecentPassReasons(userId: string): Promise<string[]> {
  const { data } = await supabase
    .from('matches')
    .select('pass_reason')
    .eq('user_id', userId)
    .eq('status', 'passed')
    .not('pass_reason', 'is', null)
    .order('created_at', { ascending: false })
    .limit(10);

  return (data ?? []).map((m) => m.pass_reason as string);
}

function computeAdaptiveWeights(recentReasons: string[]): ScoringWeights {
  const weights = { ...DEFAULT_WEIGHTS };
  if (recentReasons.length === 0) return weights;

  const counts: Record<string, number> = {};
  for (const r of recentReasons) {
    counts[r] = (counts[r] ?? 0) + 1;
  }

  const adjustments: string[] = [];

  if ((counts['too_far_away'] ?? 0) >= 3) {
    weights.location = 25;
    adjustments.push('location: 15→25');
  }
  if ((counts['different_religious_level'] ?? 0) >= 3) {
    weights.religiousness = 35;
    adjustments.push('religiousness: 25→35');
  }
  if ((counts['age_preference'] ?? 0) >= 3) {
    weights.ageGraceYears = 0;
    adjustments.push('ageGrace: 2→0');
  }

  if (adjustments.length > 0) {
    console.log('Adjusted weights based on feedback:', adjustments.join(', '));
  }

  return weights;
}

// ─── Public API ─────────────────────────────────────────────────────

export async function findNextMatch(userId: string): Promise<MatchResult> {
  // 1. Get current user's full profile
  const { data: user, error: userError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (userError || !user) return null;

  // 2. Get already-matched user IDs to exclude
  const { data: existingMatches } = await supabase
    .from('matches')
    .select('matched_user_id')
    .eq('user_id', userId);

  const excludedIds = (existingMatches ?? []).map((m) => m.matched_user_id);
  excludedIds.push(userId);

  // Exclude blocked users (both directions)
  const blockedIds = await getBlockedUserIds(userId);
  for (const id of blockedIds) excludedIds.push(id);

  // 3. Query candidates
  const oppositeGender = user.gender === 'male' ? 'female' : 'male';
  let query = supabase
    .from('profiles')
    .select('*')
    .eq('gender', oppositeGender)
    .eq('profile_completed', true)
    .eq('account_status', 'active')
    .not('photo_urls', 'eq', '{}')
    .limit(MAX_CANDIDATES);

  if (excludedIds.length > 0) {
    query = query.not('id', 'in', `(${excludedIds.join(',')})`);
  }

  const { data: candidates, error: candidatesError } = await query;

  if (candidatesError || !candidates?.length) return null;

  // 4. Compute adaptive weights from recent pass feedback
  const recentReasons = await getRecentPassReasons(userId);
  const weights = computeAdaptiveWeights(recentReasons);

  // 5. Filter and score
  let bestCandidate: Profile | null = null;
  let bestScore = -1;

  for (const candidate of candidates as Profile[]) {
    if (!passesHardFilters(user as Profile, candidate, weights.ageGraceYears)) continue;

    const score = scoreCandidate(user as Profile, candidate, weights);
    if (score > bestScore) {
      bestScore = score;
      bestCandidate = candidate;
    }
  }

  if (!bestCandidate || bestScore < 0) return null;

  return { candidate: bestCandidate, score: bestScore };
}

export async function recordAction(
  userId: string,
  matchedUserId: string,
  action: 'accepted' | 'passed',
  score: number,
  passReason?: string,
): Promise<{ mutual: boolean; conversationId?: string }> {
  // Insert the match record
  const insertData: Record<string, unknown> = {
    user_id: userId,
    matched_user_id: matchedUserId,
    status: action,
    compatibility_score: score,
  };

  if (action === 'passed' && passReason) {
    insertData.pass_reason = passReason;
    if (passReason === 'wrong_match') {
      insertData.pass_feedback = 'admin_review_needed';
    }
  }

  const { error: insertError } = await supabase
    .from('matches')
    .insert(insertData);

  if (insertError) {
    console.error('Failed to record match action:', insertError);
    return { mutual: false };
  }

  // Auto-report fake profiles (fire-and-forget)
  if (action === 'passed' && passReason === 'profile_seems_fake') {
    submitReport(userId, matchedUserId, 'fake_profile', 'Auto-reported via match feedback').catch(() => {});
  }

  // Check for mutual match
  if (action === 'accepted') {
    console.log('[recordAction] Checking reverse match:', {
      query: `matches where user_id=${matchedUserId}, matched_user_id=${userId}, status=accepted`,
    });

    const { data: reverseMatch, error: reverseError } = await supabase
      .from('matches')
      .select('id, status')
      .eq('user_id', matchedUserId)
      .eq('matched_user_id', userId)
      .eq('status', 'accepted')
      .maybeSingle();

    console.log('[recordAction] Reverse match result:', { reverseMatch, reverseError });

    if (reverseMatch) {
      // Update both to mutual
      const { error: updateError1 } = await supabase
        .from('matches')
        .update({ status: 'mutual' })
        .eq('user_id', userId)
        .eq('matched_user_id', matchedUserId);

      const { error: updateError2 } = await supabase
        .from('matches')
        .update({ status: 'mutual' })
        .eq('user_id', matchedUserId)
        .eq('matched_user_id', userId);

      console.log('[recordAction] Mutual update results:', { updateError1, updateError2 });

      // Create conversation eagerly
      const conversationId = await createConversation(userId, matchedUserId);
      console.log('[recordAction] Conversation created:', conversationId);

      // Notify both users about the mutual match (fire-and-forget)
      const matchData = { conversationId: conversationId ?? undefined };
      sendNotification(userId, 'mutual_match', "It's a Match!", 'Someone is interested in you too!', matchData);
      sendNotification(matchedUserId, 'mutual_match', "It's a Match!", 'Someone is interested in you too!', matchData);

      return { mutual: true, conversationId: conversationId ?? undefined };
    }
  }

  return { mutual: false };
}

export async function getMutualMatches(userId: string): Promise<Profile[]> {
  const { data: matches } = await supabase
    .from('matches')
    .select('matched_user_id')
    .eq('user_id', userId)
    .eq('status', 'mutual');

  if (!matches?.length) return [];

  const matchedIds = matches.map((m) => m.matched_user_id);
  const { data: profiles } = await supabase
    .from('profiles')
    .select('*')
    .in('id', matchedIds);

  return (profiles as Profile[]) ?? [];
}
