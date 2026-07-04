import { supabase } from '@/lib/supabase';

// ─── Types ─────────────────────────────────────────────────────────

export type AccountDeletion = {
  id: string;
  user_id: string;
  reason: string | null;
  scheduled_for: string;
  status: 'pending' | 'cancelled' | 'completed';
  created_at: string;
  cancelled_at: string | null;
  completed_at: string | null;
};

export type DeletionReason =
  | 'found_spouse'
  | 'privacy_concerns'
  | 'not_satisfied'
  | 'taking_break'
  | 'other';

export const DELETION_REASONS: { value: DeletionReason; label: string }[] = [
  { value: 'found_spouse', label: 'I found my spouse (Alhamdulillah!)' },
  { value: 'privacy_concerns', label: 'Privacy concerns' },
  { value: 'not_satisfied', label: 'Not satisfied with the service' },
  { value: 'taking_break', label: 'Taking a break from searching' },
  { value: 'other', label: 'Other reason' },
];

// ─── Service Functions ─────────────────────────────────────────────

export async function scheduleDeletion(
  userId: string,
  reason: string
): Promise<AccountDeletion> {
  const scheduledFor = new Date(
    Date.now() + 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  const { data, error } = await supabase
    .from('account_deletions')
    .insert({
      user_id: userId,
      reason,
      scheduled_for: scheduledFor,
      status: 'pending',
    })
    .select()
    .single();

  if (error) {
    console.error('scheduleDeletion insert error:', error);
    throw new Error('Failed to schedule account deletion');
  }

  const { error: profileError } = await supabase
    .from('profiles')
    .update({ account_status: 'deleting' })
    .eq('id', userId);

  if (profileError) {
    console.error('scheduleDeletion profile update error:', profileError);
  }

  return data as AccountDeletion;
}

export async function cancelDeletion(userId: string): Promise<void> {
  const { error: deletionError } = await supabase
    .from('account_deletions')
    .update({
      status: 'cancelled',
      cancelled_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .eq('status', 'pending');

  if (deletionError) {
    console.error('cancelDeletion error:', deletionError);
    throw new Error('Failed to cancel deletion');
  }

  const { error: profileError } = await supabase
    .from('profiles')
    .update({ account_status: 'active', account_status_until: null })
    .eq('id', userId);

  if (profileError) {
    console.error('cancelDeletion profile update error:', profileError);
    throw new Error('Failed to reactivate profile');
  }
}

export async function getPendingDeletion(
  userId: string
): Promise<AccountDeletion | null> {
  const { data, error } = await supabase
    .from('account_deletions')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'pending')
    .maybeSingle();

  if (error) {
    console.error('getPendingDeletion error:', error);
    return null;
  }

  return data as AccountDeletion | null;
}

export async function verifyPassword(
  email: string,
  password: string
): Promise<boolean> {
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  return !error;
}
