import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { supabase } from '@/lib/supabase';

type ExportData = {
  exported_at: string;
  profile: Record<string, unknown> | null;
  matches: Record<string, unknown>[];
  conversations: Record<string, unknown>[];
  messages: Record<string, unknown>[];
  walis: Record<string, unknown>[];
  notifications: Record<string, unknown>[];
  reports_filed: Record<string, unknown>[];
  blocked_users: Record<string, unknown>[];
  warnings: Record<string, unknown>[];
  push_tokens: Record<string, unknown>[];
};

async function getMessagesForUser(
  userId: string
): Promise<Record<string, unknown>[]> {
  const { data: conversations } = await supabase
    .from('conversations')
    .select('id')
    .or(`user1_id.eq.${userId},user2_id.eq.${userId}`);

  if (!conversations?.length) return [];

  const allMessages: Record<string, unknown>[] = [];
  for (const conv of conversations) {
    const { data } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conv.id);
    if (data) allMessages.push(...data);
  }

  return allMessages;
}

export async function exportUserData(userId: string): Promise<void> {
  const [
    profileResult,
    matchesResult,
    conversationsResult,
    messages,
    walisResult,
    notificationsResult,
    reportsResult,
    blockedResult,
    warningsResult,
    pushTokensResult,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).single(),
    supabase
      .from('matches')
      .select('*')
      .or(`user_id.eq.${userId},matched_user_id.eq.${userId}`),
    supabase
      .from('conversations')
      .select('*')
      .or(`user1_id.eq.${userId},user2_id.eq.${userId}`),
    getMessagesForUser(userId),
    supabase.from('walis').select('*').eq('ward_user_id', userId),
    supabase.from('notifications').select('*').eq('user_id', userId),
    supabase.from('reports').select('*').eq('reporter_id', userId),
    supabase.from('blocked_users').select('*').eq('blocker_id', userId),
    supabase.from('warnings').select('*').eq('user_id', userId),
    supabase.from('push_tokens').select('*').eq('user_id', userId),
  ]);

  const exportData: ExportData = {
    exported_at: new Date().toISOString(),
    profile: profileResult.data ?? null,
    matches: matchesResult.data ?? [],
    conversations: conversationsResult.data ?? [],
    messages,
    walis: walisResult.data ?? [],
    notifications: notificationsResult.data ?? [],
    reports_filed: reportsResult.data ?? [],
    blocked_users: blockedResult.data ?? [],
    warnings: warningsResult.data ?? [],
    push_tokens: pushTokensResult.data ?? [],
  };

  const filename = `misaq-data-export-${new Date().toISOString().split('T')[0]}.json`;
  const file = new File(Paths.cache, filename);

  file.write(JSON.stringify(exportData, null, 2));

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Export Your Data',
      UTI: 'public.json',
    });
  }

  file.delete();
}
