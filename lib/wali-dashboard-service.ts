import { supabase } from './supabase';
import type { Profile } from '@/types/profile';
import type { Conversation, Message } from './chat-service';
import type { WaliRecord } from './wali-service';

// ─── Types ─────────────────────────────────────────────────────────

export type WaliDashboardData = {
  waliRecord: WaliRecord;
  wardProfile: Profile;
};

export type ActiveMatchData = {
  matchProfile: Profile;
  taarufConversation: Conversation;
  compatibilityScore: number;
};

export type WaliChannelInfo = {
  conversation: Conversation;
  channelType: string;
  otherParticipant: { id: string; full_name: string | null; photo_urls: string[] };
  relationLabel: string;
  lastMessage: { content: string; created_at: string; sender_id: string } | null;
  unreadCount: number;
};

export type MessageWithTranscript = Message & {
  transcript?: string | null;
};

// ─── Service Functions ─────────────────────────────────────────────

export async function getWaliInfo(
  waliAuthUserId: string
): Promise<WaliDashboardData | null> {
  const { data: waliData, error: waliError } = await supabase
    .from('walis')
    .select('*')
    .eq('wali_auth_user_id', waliAuthUserId)
    .eq('status', 'confirmed')
    .maybeSingle();

  if (waliError || !waliData) return null;

  const { data: wardProfile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', waliData.ward_user_id)
    .single();

  if (profileError || !wardProfile) return null;

  return {
    waliRecord: waliData as WaliRecord,
    wardProfile: wardProfile as Profile,
  };
}

export async function getWardActiveMatch(
  waliAuthUserId: string
): Promise<ActiveMatchData | null> {
  // Use SECURITY DEFINER function to bypass RLS on matches/conversations tables
  // The wali authenticates as themselves but needs to read the ward's match data
  const { data, error } = await supabase.rpc('get_ward_match_data', {
    p_wali_user_id: waliAuthUserId,
  });

  if (error || !data || data.length === 0) {
    console.log('[WaliDashboard] get_ward_match_data:', error?.message ?? 'no match found');
    return null;
  }

  const { other_user_id, conversation_id, compatibility_score } = data[0];
  if (!other_user_id) return null;

  // Fetch match's profile (profiles table has broad read access for authenticated users)
  const { data: matchProfile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', other_user_id)
    .single();

  if (!matchProfile) return null;

  // Construct minimal conversation object — only .id is used downstream
  const taarufConversation = { id: conversation_id } as Conversation;

  return {
    matchProfile: matchProfile as Profile,
    taarufConversation,
    compatibilityScore: compatibility_score ?? 0,
  };
}

export async function getOrCreateWaliChannel(
  parentConversationId: string,
  channelType: 'wali_ward' | 'wali_wali' | 'wali_match',
  participant1Id: string,
  participant2Id: string
): Promise<Conversation | null> {
  // Check if channel already exists.
  //
  // The `conversations_unique_pair UNIQUE (user1_id, user2_id)` constraint is
  // GLOBAL — there can be at most one conversation per ordered user pair across
  // the whole table, regardless of `conversation_type` or
  // `parent_conversation_id`. Filtering by parent here would miss persistent
  // pair channels (e.g. wali_ward, which logically spans the ward's successive
  // matches) and the subsequent insert would violate the unique constraint
  // (Postgres error 23505). We keep the `conversation_type` filter as a small
  // safety guard against the (degenerate) case where the same pair has a row
  // of a different type.
  const { data: existing } = await supabase
    .from('conversations')
    .select('*')
    .eq('conversation_type', channelType)
    .or(
      `and(user1_id.eq.${participant1Id},user2_id.eq.${participant2Id}),and(user1_id.eq.${participant2Id},user2_id.eq.${participant1Id})`
    )
    .maybeSingle();

  if (existing) return existing as Conversation;

  // Create new channel
  const { data: created, error } = await supabase
    .from('conversations')
    .insert({
      user1_id: participant1Id,
      user2_id: participant2Id,
      conversation_type: channelType,
      parent_conversation_id: parentConversationId,
    })
    .select()
    .single();

  if (error) {
    console.error('Error creating wali channel:', error);
    return null;
  }

  return created as Conversation;
}

export async function getWaliChannels(
  waliAuthUserId: string,
  parentConversationId: string
): Promise<WaliChannelInfo[]> {
  // Type-aware lookup. `wali_match` is per-ta'aruf (the match changes each
  // taaruf), so filtering by parent_conversation_id is correct. `wali_ward`
  // and `wali_wali` are persistent per user pair (the global
  // conversations_unique_pair constraint ensures one row per pair), so they
  // span the ward's successive matches — filtering by parent_conversation_id
  // would hide them from later ta'arufs' chat lists. Split into two queries
  // and concat.
  const [matchRes, persistentRes] = await Promise.all([
    supabase
      .from('conversations')
      .select('*')
      .eq('conversation_type', 'wali_match')
      .eq('parent_conversation_id', parentConversationId)
      .or(`user1_id.eq.${waliAuthUserId},user2_id.eq.${waliAuthUserId}`),
    supabase
      .from('conversations')
      .select('*')
      .in('conversation_type', ['wali_ward', 'wali_wali'])
      .or(`user1_id.eq.${waliAuthUserId},user2_id.eq.${waliAuthUserId}`),
  ]);

  const channels = [...(matchRes.data ?? []), ...(persistentRes.data ?? [])];

  if (channels.length === 0) return [];

  const results: WaliChannelInfo[] = [];

  for (const channel of channels) {
    const otherUserId =
      channel.user1_id === waliAuthUserId ? channel.user2_id : channel.user1_id;

    // For wali_wali channels, the other party is a wali — look up in walis table
    let otherProfile: { id: string; full_name: string | null; photo_urls: string[] } | null = null;
    if (channel.conversation_type === 'wali_wali') {
      const { data: waliData } = await supabase
        .from('walis')
        .select('wali_auth_user_id, name, photo_url, relationship')
        .eq('wali_auth_user_id', otherUserId)
        .eq('status', 'confirmed')
        .maybeSingle();

      otherProfile = waliData
        ? { id: otherUserId, full_name: waliData.name, photo_urls: waliData.photo_url ? [waliData.photo_url] : [] }
        : null;
    } else {
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, photo_urls')
        .eq('id', otherUserId)
        .single();
      otherProfile = data;
    }

    const { data: lastMsg } = await supabase
      .from('messages')
      .select('content, created_at, sender_id')
      .eq('conversation_id', channel.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const { count: unreadCount } = await supabase
      .from('messages')
      .select('id', { count: 'exact', head: true })
      .eq('conversation_id', channel.id)
      .eq('read', false)
      .neq('sender_id', waliAuthUserId);

    let relationLabel = 'Contact';
    if (channel.conversation_type === 'wali_ward') relationLabel = 'Your Ward';
    else if (channel.conversation_type === 'wali_match') relationLabel = 'Match';
    else if (channel.conversation_type === 'wali_wali') relationLabel = 'Other Guardian';

    results.push({
      conversation: channel as Conversation,
      channelType: channel.conversation_type,
      otherParticipant: otherProfile ?? {
        id: otherUserId,
        full_name: null,
        photo_urls: [],
      },
      relationLabel,
      lastMessage: lastMsg ?? null,
      unreadCount: unreadCount ?? 0,
    });
  }

  return results;
}

export async function getOtherWali(
  taarufConversationId: string,
  currentWaliAuthUserId: string
): Promise<{ waliAuthUserId: string; name: string; relationship: string } | null> {
  // Get the taaruf conversation to find both user IDs
  const { data: conv } = await supabase
    .from('conversations')
    .select('user1_id, user2_id')
    .eq('id', taarufConversationId)
    .single();

  if (!conv) return null;

  // For each user in the conversation, check if they have a confirmed wali
  for (const userId of [conv.user1_id, conv.user2_id]) {
    const { data: wali } = await supabase
      .from('walis')
      .select('wali_auth_user_id, name, relationship')
      .eq('ward_user_id', userId)
      .eq('status', 'confirmed')
      .maybeSingle();

    if (wali && wali.wali_auth_user_id && wali.wali_auth_user_id !== currentWaliAuthUserId) {
      return {
        waliAuthUserId: wali.wali_auth_user_id,
        name: wali.name,
        relationship: wali.relationship,
      };
    }
  }

  return null;
}

export async function flagMessage(
  messageId: string,
  conversationId: string,
  flaggedById: string,
  reason?: string
): Promise<boolean> {
  const { error } = await supabase.from('flagged_messages').insert({
    message_id: messageId,
    conversation_id: conversationId,
    flagged_by: flaggedById,
    reason: reason ?? null,
  });

  if (error) {
    console.error('Error flagging message:', error);
    return false;
  }
  return true;
}

export async function getFlaggedMessageIds(
  conversationId: string,
  flaggedById: string
): Promise<Set<string>> {
  const { data } = await supabase
    .from('flagged_messages')
    .select('message_id')
    .eq('conversation_id', conversationId)
    .eq('flagged_by', flaggedById);

  return new Set((data ?? []).map((d) => d.message_id));
}

export async function getMessagesWithTranscript(
  conversationId: string
): Promise<MessageWithTranscript[]> {
  const { data, error } = await supabase
    .from('messages')
    .select('*, transcript')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (error) {
    console.error('[getMessagesWithTranscript] Error:', error);
    return [];
  }

  return (data ?? []) as MessageWithTranscript[];
}

// ─── Caches (module-level, in-memory) ───────────────────────────────
// Stale-while-revalidate snapshots of what the wali overview + chats screens
// paint, so tab focus is instant. Each keyed by the wali auth user id; cleared
// on sign-out via the dedicated clearXxxCache() exports.

export type WaliOverviewCachePayload = {
  dashboardData: WaliDashboardData;
  activeMatch: ActiveMatchData | null;
  hasOtherWali: boolean;
};

export type WaliChatsCachePayload = {
  dashboardData: WaliDashboardData;
  activeMatch: ActiveMatchData | null;
  channels: WaliChannelInfo[];
};

let _cachedOverview: WaliOverviewCachePayload | null = null;
let _cachedOverviewUserId: string | null = null;

let _cachedWaliChats: WaliChatsCachePayload | null = null;
let _cachedWaliChatsUserId: string | null = null;

export function getCachedWaliOverview(userId: string): WaliOverviewCachePayload | null {
  return _cachedOverviewUserId === userId ? _cachedOverview : null;
}
export function setCachedWaliOverview(userId: string, payload: WaliOverviewCachePayload): void {
  _cachedOverviewUserId = userId;
  _cachedOverview = payload;
}
export function clearWaliOverviewCache(): void {
  _cachedOverview = null;
  _cachedOverviewUserId = null;
}

export function getCachedWaliChats(userId: string): WaliChatsCachePayload | null {
  return _cachedWaliChatsUserId === userId ? _cachedWaliChats : null;
}
export function setCachedWaliChats(userId: string, payload: WaliChatsCachePayload): void {
  _cachedWaliChatsUserId = userId;
  _cachedWaliChats = payload;
}
export function clearWaliChatsCache(): void {
  _cachedWaliChats = null;
  _cachedWaliChatsUserId = null;
}
