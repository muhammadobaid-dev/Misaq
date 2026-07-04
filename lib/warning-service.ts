import { supabase } from '@/lib/supabase';

// ─── Types ─────────────────────────────────────────────────────────

export type Warning = {
  id: string;
  user_id: string;
  warning_level: number;
  reason: string;
  report_id: string | null;
  action_taken: string;
  action_expires_at: string | null;
  appealed: boolean;
  appeal_text: string | null;
  appeal_status: 'pending' | 'upheld' | 'reversed' | null;
  created_at: string;
};

export const ACTION_LABELS: Record<string, string> = {
  warning: 'Warning',
  second_warning: 'Second Warning',
  '48h_pause': '48-Hour Account Pause',
  '7d_suspend': '7-Day Account Suspension',
  permanent_ban: 'Permanent Account Suspension',
};

// ─── Service Functions ─────────────────────────────────────────────

export async function getMyWarnings(userId: string): Promise<Warning[]> {
  const { data, error } = await supabase
    .from('warnings')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('getMyWarnings error:', error);
    return [];
  }

  return data as Warning[];
}

export async function getLatestWarning(
  userId: string
): Promise<Warning | null> {
  const { data, error } = await supabase
    .from('warnings')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('getLatestWarning error:', error);
    return null;
  }

  return data as Warning | null;
}

export async function submitAppeal(
  warningId: string,
  appealText: string
): Promise<void> {
  const { error } = await supabase
    .from('warnings')
    .update({
      appealed: true,
      appeal_text: appealText,
      appeal_status: 'pending',
    })
    .eq('id', warningId);

  if (error) {
    console.error('submitAppeal error:', error);
    throw new Error(error.message);
  }
}

export async function checkAccountStatus(userId: string): Promise<{
  account_status: string;
  account_status_until: string | null;
  warning_count: number;
}> {
  const { data, error } = await supabase
    .from('profiles')
    .select('account_status, account_status_until, warning_count')
    .eq('id', userId)
    .single();

  if (error || !data) {
    return { account_status: 'active', account_status_until: null, warning_count: 0 };
  }

  return {
    account_status: data.account_status ?? 'active',
    account_status_until: data.account_status_until,
    warning_count: data.warning_count ?? 0,
  };
}
