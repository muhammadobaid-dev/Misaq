import { ActionSheetIOS, Alert, Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

// ─── Types ─────────────────────────────────────────────────────────

export type ReportReason =
  | 'fake_profile'
  | 'inappropriate_behavior'
  | 'suspected_married'
  | 'harassment'
  | 'spam'
  | 'inappropriate_photos'
  | 'contact_info_sharing'
  | 'other';

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: 'fake_profile', label: 'Fake profile' },
  { value: 'inappropriate_behavior', label: 'Inappropriate behavior' },
  { value: 'suspected_married', label: 'Suspected to be married' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'spam', label: 'Spam' },
  { value: 'inappropriate_photos', label: 'Inappropriate photos' },
  { value: 'contact_info_sharing', label: 'Sharing contact information' },
  { value: 'other', label: 'Other' },
];

// ─── Report Functions ──────────────────────────────────────────────

export async function submitReport(
  reporterId: string,
  reportedUserId: string,
  reason: ReportReason,
  description?: string,
  evidenceType?: string,
  evidenceId?: string
): Promise<void> {
  const { error } = await supabase.from('reports').insert({
    reporter_id: reporterId,
    reported_user_id: reportedUserId,
    reason,
    description: description || null,
    evidence_type: evidenceType || null,
    evidence_id: evidenceId || null,
  });

  if (error) {
    console.error('submitReport error:', error);
    throw new Error(error.message);
  }
}

// ─── Block Functions ───────────────────────────────────────────────

export async function blockUser(
  blockerId: string,
  blockedUserId: string
): Promise<void> {
  // 1. Insert block record
  const { error: blockError } = await supabase.from('blocked_users').insert({
    blocker_id: blockerId,
    blocked_user_id: blockedUserId,
  });

  if (blockError) {
    // Ignore unique violation (already blocked)
    if (!blockError.message.includes('duplicate')) {
      console.error('blockUser error:', blockError);
      throw new Error(blockError.message);
    }
  }

  // 2. Close any conversations between these users
  // Find conversations where either user is user1 or user2
  const { data: conversations } = await supabase
    .from('conversations')
    .select('id')
    .or(
      `and(user1_id.eq.${blockerId},user2_id.eq.${blockedUserId}),and(user1_id.eq.${blockedUserId},user2_id.eq.${blockerId})`
    );

  if (conversations && conversations.length > 0) {
    const convIds = conversations.map((c) => c.id);
    await supabase
      .from('conversations')
      .update({ status: 'blocked' })
      .in('id', convIds);
  }

  // 3. Delete match records between the two users
  await supabase
    .from('matches')
    .delete()
    .eq('user_id', blockerId)
    .eq('matched_user_id', blockedUserId);

  await supabase
    .from('matches')
    .delete()
    .eq('user_id', blockedUserId)
    .eq('matched_user_id', blockerId);
}

export async function unblockUser(
  blockerId: string,
  blockedUserId: string
): Promise<void> {
  const { error } = await supabase
    .from('blocked_users')
    .delete()
    .eq('blocker_id', blockerId)
    .eq('blocked_user_id', blockedUserId);

  if (error) {
    console.error('unblockUser error:', error);
    throw new Error(error.message);
  }
}

export async function getBlockedUserIds(userId: string): Promise<Set<string>> {
  // Get users I blocked
  const { data: blockedByMe } = await supabase
    .from('blocked_users')
    .select('blocked_user_id')
    .eq('blocker_id', userId);

  // Get users who blocked me
  const { data: blockedMe } = await supabase
    .from('blocked_users')
    .select('blocker_id')
    .eq('blocked_user_id', userId);

  const ids = new Set<string>();
  for (const row of blockedByMe ?? []) ids.add(row.blocked_user_id);
  for (const row of blockedMe ?? []) ids.add(row.blocker_id);
  return ids;
}

export async function isBlocked(
  userId1: string,
  userId2: string
): Promise<boolean> {
  const { data } = await supabase
    .from('blocked_users')
    .select('id')
    .or(
      `and(blocker_id.eq.${userId1},blocked_user_id.eq.${userId2}),and(blocker_id.eq.${userId2},blocked_user_id.eq.${userId1})`
    )
    .limit(1);

  return (data?.length ?? 0) > 0;
}

// ─── Action Sheet Helper ───────────────────────────────────────────

type ActionOption = {
  label: string;
  onPress: () => void;
  destructive?: boolean;
};

export function showActionMenu(
  title: string,
  options: ActionOption[]
): void {
  if (Platform.OS === 'ios') {
    const labels = [...options.map((o) => o.label), 'Cancel'];
    const destructiveIndex = options.findIndex((o) => o.destructive);

    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: labels,
        cancelButtonIndex: options.length,
        destructiveButtonIndex: destructiveIndex >= 0 ? destructiveIndex : undefined,
        title,
      },
      (index) => {
        if (index < options.length) {
          options[index].onPress();
        }
      }
    );
  } else {
    Alert.alert(
      title,
      undefined,
      [
        ...options.map((o) => ({
          text: o.label,
          onPress: o.onPress,
          style: (o.destructive ? 'destructive' : 'default') as 'destructive' | 'default',
        })),
        { text: 'Cancel', style: 'cancel' as const },
      ]
    );
  }
}
