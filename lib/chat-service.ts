import { supabase } from './supabase';
import { sendNotification } from './notification-service';

export type Conversation = {
  id: string;
  user1_id: string;
  user2_id: string;
  status: 'active' | 'closed' | 'blocked';
  paid_user1: boolean;
  paid_user2: boolean;
  wali_user1_id: string | null;
  wali_user2_id: string | null;
  created_at: string;
  updated_at: string;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  message_type?: 'text' | 'voice' | null;
  audio_url?: string | null;
  audio_duration_seconds?: number | null;
  read: boolean;
  created_at: string;
};

export type ConversationWithDetails = {
  id: string;
  status: Conversation['status'];
  conversationType: string | null;
  /** True when this is a user-to-match taaruf with at least one wali assigned —
   *  used by the chat list to show a "supervised" shield next to the name.
   *  Wali-channel rows themselves (wali_ward/wali_match/wali_wali) report false
   *  to avoid a tautological shield on the wali's own chats. */
  hasWaliSupervision: boolean;
  otherUser: {
    id: string;
    full_name: string | null;
    photo_urls: string[];
    verification_status: string | null;
    isWali?: boolean;
    relationship?: string;
    wardName?: string;
    wardUserId?: string;
  };
  lastMessage: {
    content: string;
    created_at: string;
    sender_id: string;
    message_type?: 'text' | 'voice';
  } | null;
  unreadCount: number;
};

export async function createConversation(user1Id: string, user2Id: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('conversations')
    .insert({ user1_id: user1Id, user2_id: user2Id })
    .select('id')
    .single();

  if (error) {
    console.error('Error creating conversation:', error);
    return null;
  }

  return data.id;
}

export async function getConversations(userId: string): Promise<ConversationWithDetails[]> {
  const { data: conversations, error: convsError } = await supabase
    .from('conversations')
    .select('*')
    .or(`user1_id.eq.${userId},user2_id.eq.${userId}`)
    .or('conversation_type.is.null,conversation_type.in.(taaruf,wali_ward,wali_match)')
    .order('updated_at', { ascending: false });

  if (convsError) {
    console.error('Error fetching conversations:', convsError);
    return [];
  }

  if (!conversations || conversations.length === 0) {
    return [];
  }

  const otherUserIds = conversations.map((conv) =>
    conv.user1_id === userId ? conv.user2_id : conv.user1_id
  );

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, full_name, photo_urls, verification_status')
    .in('id', otherUserIds);

  if (profilesError) {
    console.error('Error fetching profiles:', profilesError);
  }

  const profileMap = new Map<string, { id: string; full_name: string | null; photo_urls: string[]; verification_status: string | null }>();
  for (const profile of profiles ?? []) {
    profileMap.set(profile.id, profile);
  }

  // Find IDs where profile data is missing or null full_name (likely wali users)
  const missingIds = otherUserIds.filter(id => {
    const p = profileMap.get(id);
    return !p || !p.full_name;
  });

  // Wali lookup for missing IDs — wali data lives in walis table, not profiles
  const waliMap = new Map<string, { name: string; photo_url: string | null; relationship: string; ward_user_id: string }>();
  if (missingIds.length > 0) {
    const { data: waliRecords } = await supabase
      .from('walis')
      .select('wali_auth_user_id, name, photo_url, relationship, ward_user_id')
      .in('wali_auth_user_id', missingIds)
      .eq('status', 'confirmed');
    for (const w of waliRecords ?? []) {
      if (w.wali_auth_user_id) waliMap.set(w.wali_auth_user_id, w);
    }
  }

  // Ward name lookup for wali entries (for subtitle context when viewer is NOT the ward)
  const wardUserIds = [...new Set([...waliMap.values()].map(w => w.ward_user_id))];
  const wardNameMap = new Map<string, string>();
  if (wardUserIds.length > 0) {
    const { data: wardProfiles } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', wardUserIds);
    for (const wp of wardProfiles ?? []) {
      if (wp.full_name) wardNameMap.set(wp.id, wp.full_name.split(' ')[0]);
    }
  }

  // Per-conversation lookups (last message + unread count) used to run
  // serially in a for-loop — 2N round trips, where N is the conversation
  // count. With N=10 on wifi (~150 ms/RT) that hit ~3 s. Promise.all
  // collapses them to one parallel batch (~1 RT wall-clock).
  const results = await Promise.all(
    conversations.map(async (conv): Promise<ConversationWithDetails> => {
      const otherUserId = conv.user1_id === userId ? conv.user2_id : conv.user1_id;
      const profileData = profileMap.get(otherUserId);
      const waliData = waliMap.get(otherUserId);

      const otherUser = waliData
        ? {
            id: otherUserId,
            full_name: waliData.name,
            photo_urls: waliData.photo_url ? [waliData.photo_url] : [],
            verification_status: 'verified' as string | null,
            isWali: true,
            relationship: waliData.relationship,
            wardName: wardNameMap.get(waliData.ward_user_id) ?? undefined,
            wardUserId: waliData.ward_user_id,
          }
        : {
            id: otherUserId,
            full_name: profileData?.full_name ?? null,
            photo_urls: profileData?.photo_urls ?? [],
            verification_status: profileData?.verification_status ?? null,
          };

      const [lastMsgRes, unreadRes] = await Promise.all([
        supabase
          .from('messages')
          .select('content, created_at, sender_id, message_type')
          .eq('conversation_id', conv.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('messages')
          .select('id', { count: 'exact', head: true })
          .eq('conversation_id', conv.id)
          .eq('read', false)
          .neq('sender_id', userId),
      ]);

      const conversationType = conv.conversation_type ?? null;
      const hasWaliSupervision =
        (conv.wali_user1_id != null || conv.wali_user2_id != null) &&
        (conversationType == null || conversationType === 'taaruf');

      return {
        id: conv.id,
        status: conv.status,
        conversationType,
        hasWaliSupervision,
        otherUser,
        lastMessage: lastMsgRes.data ?? null,
        unreadCount: unreadRes.count ?? 0,
      };
    }),
  );

  results.sort((a, b) => {
    if (!a.lastMessage && !b.lastMessage) return 0;
    if (!a.lastMessage) return 1;
    if (!b.lastMessage) return -1;
    return new Date(b.lastMessage.created_at).getTime() - new Date(a.lastMessage.created_at).getTime();
  });

  return results;
}

// ─── Conversations cache (module-level, in-memory) ──────────────────
// The chats tab uses these to render the last known list instantly on focus,
// then silently refresh in the background. Cleared on sign-out via
// clearConversationsCache() so a different user signing in next can't see
// the prior user's chat list.

let _cachedConversations: ConversationWithDetails[] | null = null;
let _cachedUserId: string | null = null;

/** Returns the cached list if it belongs to this user, else null. */
export function getCachedConversations(userId: string): ConversationWithDetails[] | null {
  return _cachedUserId === userId ? _cachedConversations : null;
}

/** Stores the most recent successful fetch so the next tab focus is instant. */
export function setCachedConversations(userId: string, convs: ConversationWithDetails[]): void {
  _cachedUserId = userId;
  _cachedConversations = convs;
}

/** Called by forceSignOut so a different user signing in next doesn't see
 *  the prior user's chat list. */
export function clearConversationsCache(): void {
  _cachedConversations = null;
  _cachedUserId = null;
}

export async function getMessages(
  conversationId: string,
  before?: string
): Promise<Message[]> {
  let query = supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (before) {
    query = query.lt('created_at', before);
  }

  const { data, error } = await query;

  if (error) {
    console.error('[getMessages] Error:', JSON.stringify(error));
    return [];
  }

  console.log(`[getMessages] Loaded ${data?.length ?? 0} messages for ${conversationId}`);
  return data ?? [];
}

// --- Profanity filter ---

const PROFANITY_LIST = [
  // English vulgar words and variations
  'fuck', 'fuk', 'fck', 'fuq', 'fook', 'fack',
  'shit', 'sh1t', 'sht',
  'bitch', 'b1tch', 'btch',
  'ass',
  'asshole', 'arsehole',
  'dick', 'd1ck',
  'pussy',
  'whore', 'wh0re',
  'slut',
  'cunt',
  'bastard',
  'piss', 'p1ss',
  'cock', 'c0ck',
  'twat',
  'wanker',
  'bollocks',
  'motherfucker',
  'stfu', 'gtfo',
  // Roman Urdu vulgar words and variations
  'bhenchod', 'benchod', 'bhenchd',
  'madarchod', 'motherchod',
  'bc', 'mc',
  'chutiya', 'chutia', 'chtiya',
  'gaandu', 'gaand', 'gandu',
  'harami', 'haraamzada', 'haramzada',
  'kutta', 'kutti', 'kutiya',
  'randi', 'rndi',
  'sala', 'saala', 'saale',
  'haramkhor',
  'lund', 'lodu', 'tatto', 'ullu',
  // Transliterated Arabic vulgar words
  'kuss', 'sharmoota', 'sharmoot', 'sharmuta',
  'kalb', 'himar', 'khara',
];

const PROFANITY_PHRASES = [
  'f*ck', 'f**k', 's**t', 'b*tch', 'a**hole', 'd*ck', 'p*ssy', 'sl*t', 'c*nt',
  'bhen chod', 'haram khor',
  'ibn el sharmoota', 'ya kalb', 'ya himar',
];

const PROFANITY_SET = new Set(PROFANITY_LIST);

function normalizeLeetspeak(text: string): string {
  return text
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's');
}

function collapseRepeatedChars(word: string): string {
  return word.replace(/(.)\1+/g, '$1');
}

function stripSeparators(text: string): string {
  return text.replace(/[.\-_]/g, '');
}

export function containsProfanity(content: string): boolean {
  const lower = content.toLowerCase();

  // Check multi-word phrases first (including phrases with special chars like f*ck)
  for (const phrase of PROFANITY_PHRASES) {
    if (lower.includes(phrase)) return true;
  }

  // Split into words and check each word with various normalizations
  const rawWords = lower.split(/\s+/);
  for (const rawWord of rawWords) {
    // Strip leading/trailing punctuation so "ass!" → "ass", "fuck." → "fuck"
    const word = rawWord.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, '');
    if (!word) continue;

    // Direct match
    if (PROFANITY_SET.has(word)) return true;

    // Strip separators between letters (f.u.c.k, f-u-c-k, f_u_c_k)
    const stripped = stripSeparators(word);
    if (PROFANITY_SET.has(stripped)) return true;

    // Leetspeak normalization
    const leet = normalizeLeetspeak(word);
    if (PROFANITY_SET.has(leet)) return true;

    // Leetspeak + strip separators
    const leetStripped = stripSeparators(leet);
    if (PROFANITY_SET.has(leetStripped)) return true;

    // Collapse repeated chars (fuuuuck → fuck, shiiit → shit)
    const collapsed = collapseRepeatedChars(word);
    if (PROFANITY_SET.has(collapsed)) return true;

    // All combined: leetspeak + strip + collapse
    const allNormalized = collapseRepeatedChars(leetStripped);
    if (PROFANITY_SET.has(allNormalized)) return true;
  }

  // Also check joined words with separators stripped for multi-word profanity
  // e.g. "b.h.e.n.c.h.o.d" as one token
  const joinedStripped = stripSeparators(lower);
  for (const phrase of PROFANITY_LIST) {
    if (phrase.length > 3 && joinedStripped.includes(phrase)) {
      // Verify it was actually separated by dots/dashes/underscores in original
      const separatedPattern = new RegExp(
        phrase.split('').join('[.\\-_]+'),
        'i'
      );
      if (separatedPattern.test(lower)) return true;
    }
  }

  return false;
}

// --- Contact info detection ---

const PLATFORMS = 'whatsapp|whats\\s*app|insta(?:gram)?|snap(?:chat)?|facebook|fb|twitter|x|telegram|signal|discord|tik\\s*tok|youtube|viber|imo|skype|zoom|facetime|wechat|line';

const CONTACT_INFO_PATTERNS = [
  // Phone numbers: 7+ digits with optional separators, country codes, parentheses
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,}[\s.-]?\d{3,}/,
  // Email addresses
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
  // @handles (@username with 3+ chars)
  /@[a-zA-Z0-9_.]{3,}/,
  // URLs
  /(?:https?:\/\/|www\.)[^\s]+/i,
  // Domain patterns (.com, .org, .net, .io etc)
  /\b[a-zA-Z0-9.-]+\.(?:com|org|net|io|co|me|app|dev|xyz)\b/i,
  // Contact-sharing phrases (no platform needed)
  /\b(?:my\s+number\s+is|my\s+email\s+is|dm\s+me|call\s+me\s+(?:on|at))\b/i,
  // Intent-based: "add me on / message me on / text me on / dm me on" + platform
  new RegExp(`\\b(?:add|message|msg|text|dm|hit)\\s+me\\s+(?:on|at|via)\\s+(?:${PLATFORMS})\\b`, 'i'),
  // Intent-based: "my whatsapp/insta/snap is" or "here's my whatsapp/insta"
  new RegExp(`\\b(?:my|here'?s?\\s+my)\\s+(?:${PLATFORMS})\\b`, 'i'),
  // Intent-based: "let's move to / let's talk on / lets switch to" + platform
  new RegExp(`\\blet'?s?\\s+(?:move|talk|switch|chat|go)\\s+(?:to|on)\\s+(?:${PLATFORMS})\\b`, 'i'),
  // Intent-based: "contact me on/at/via" or "reach me on/at"
  /\b(?:contact|reach)\s+me\s+(?:on|at|via)\b/i,

  // --- New patterns: request for contact info ---

  // "give/gimme/share/send/drop me your [platform]"
  new RegExp(`(?:give|gimme|share|send|drop)\\s+(?:me\\s+)?(?:your|ur)\\s+(?:${PLATFORMS})`, 'i'),
  // "what's your / whats your / what is your [platform]"
  new RegExp(`what(?:'?s|\\s+is)\\s+(?:your|ur)\\s+(?:${PLATFORMS})`, 'i'),
  // "your [platform] id/handle/username"
  new RegExp(`(?:your|ur)\\s+(?:${PLATFORMS})\\s+(?:id|handle|username)`, 'i'),
  // "hit me up on / hmu on [platform]"
  new RegExp(`(?:hit\\s+me\\s+up|hmu)\\s+on\\s+(?:${PLATFORMS})`, 'i'),
  // "find me on / follow me on [platform]"
  new RegExp(`(?:find|follow)\\s+me\\s+on\\s+(?:${PLATFORMS})`, 'i'),
  // "connect on / connect with me on [platform]"
  new RegExp(`connect\\s+(?:with\\s+me\\s+)?on\\s+(?:${PLATFORMS})`, 'i'),
  // "your [platform]?" — just asking "your insta?" or "your snap?"
  new RegExp(`(?:your|ur)\\s+(?:${PLATFORMS})\\s*\\??`, 'i'),

  // Contact number/email request patterns
  /(?:give|gimme|share|send|drop)\s+(?:me\s+)?(?:your|ur)\s+(?:number|email)/i,
  /what(?:'?s|\s+is)\s+(?:your|ur)\s+(?:number|email)/i,
  /can\s+i\s+(?:get|have)\s+(?:your|ur)\s+(?:number|email)/i,
  /(?:send|share)\s+(?:me\s+)?(?:your|ur)\s+(?:number|email)/i,
];

const PHONE_REGEX = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,}[\s.-]?\d{3,}/;

export function containsContactInfo(content: string): boolean {
  // Preprocess: collapse spaced-out digit sequences (e.g. "0 3 1 5 7 9 7 7 9 8 8")
  const preprocessed = content.replace(
    /(\d[\s.\-]){6,}\d/g,
    (match) => match.replace(/[\s.\-]/g, '')
  );

  // Check phone regex on both original and preprocessed
  if (PHONE_REGEX.test(content) || PHONE_REGEX.test(preprocessed)) {
    return true;
  }

  // Check all other patterns on original content
  for (let i = 1; i < CONTACT_INFO_PATTERNS.length; i++) {
    if (CONTACT_INFO_PATTERNS[i].test(content)) return true;
  }

  // Also check non-phone patterns on preprocessed content
  for (let i = 1; i < CONTACT_INFO_PATTERNS.length; i++) {
    if (CONTACT_INFO_PATTERNS[i].test(preprocessed)) return true;
  }

  return false;
}

export async function getOtherParticipant(
  conversationId: string,
  userId: string
): Promise<string | null> {
  const { data } = await supabase
    .from('conversations')
    .select('user1_id, user2_id')
    .eq('id', conversationId)
    .single();

  if (!data) return null;
  return data.user1_id === userId ? data.user2_id : data.user1_id;
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  content: string
): Promise<{ message: Message | null; blocked: boolean; reason?: string }> {
  // Layer 0: Client-side regex for instant feedback
  if (containsProfanity(content)) {
    return { message: null, blocked: true, reason: 'profanity' };
  }
  if (containsContactInfo(content)) {
    return { message: null, blocked: true, reason: 'contact_info' };
  }

  // Layer 1+2: Server-side AI moderation
  console.log('[sendMessage] Calling moderate-text-message Edge Function...');
  try {
    const { data: modResult, error: modError } = await supabase.functions.invoke(
      'moderate-text-message',
      { body: { content, senderId, conversationId } }
    );

    console.log('[sendMessage] Moderation result:', JSON.stringify({ data: modResult, error: modError }));

    if (!modError && modResult && !modResult.allowed) {
      console.log('[sendMessage] Message BLOCKED by server. Reason:', modResult.reason);
      return { message: null, blocked: true, reason: modResult.reason };
    }
    // If Edge Function errors → fail open (message goes through)
    if (modError) {
      console.warn('[sendMessage] Moderation function error — failing open:', modError);
    }
  } catch (e) {
    console.warn('[sendMessage] Moderation function exception — failing open:', e);
  }

  console.log('[sendMessage] Message ALLOWED. Proceeding to insert.');
  // Insert message (only reached if allowed)
  const { data, error } = await supabase
    .from('messages')
    .insert({ conversation_id: conversationId, sender_id: senderId, content })
    .select()
    .single();

  if (error) {
    console.error('Error sending message:', error);
    return { message: null, blocked: false };
  }

  const { error: updateError } = await supabase
    .from('conversations')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', conversationId);

  if (updateError) {
    console.error('Error updating conversation timestamp:', updateError);
  }

  // Push notification (fire-and-forget)
  getOtherParticipant(conversationId, senderId).then((recipientId) => {
    if (recipientId) {
      sendNotification(recipientId, 'new_message', 'New Message', 'You have a new message', {
        conversationId,
      });
    }
  });

  return { message: data, blocked: false };
}

export async function markAsRead(conversationId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('messages')
    .update({ read: true })
    .eq('conversation_id', conversationId)
    .neq('sender_id', userId)
    .eq('read', false);

  if (error) {
    console.error('Error marking messages as read:', error);
  }
}

export function subscribeToMessages(
  conversationId: string,
  callback: (message: Message) => void
): () => void {
  const channel = supabase
    .channel(`messages:${conversationId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => {
        callback(payload.new as Message);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function getConversationDetails(
  conversationId: string
): Promise<Conversation | null> {
  const { data, error } = await supabase
    .from('conversations')
    .select('*')
    .eq('id', conversationId)
    .single();

  if (error) {
    console.error('Error fetching conversation details:', error);
    return null;
  }

  return data;
}

export async function markAsPaid(
  conversationId: string,
  userId: string
): Promise<boolean> {
  // First determine which user slot this userId occupies
  const conv = await getConversationDetails(conversationId);
  if (!conv) return false;

  const field = conv.user1_id === userId ? 'paid_user1' : 'paid_user2';

  const { error } = await supabase
    .from('conversations')
    .update({ [field]: true })
    .eq('id', conversationId);

  if (error) {
    console.error('Error marking as paid:', error);
    return false;
  }

  return true;
}

export async function getConversationByParticipants(
  userId1: string,
  userId2: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from('conversations')
    .select('id')
    .or(
      `and(user1_id.eq.${userId1},user2_id.eq.${userId2}),and(user1_id.eq.${userId2},user2_id.eq.${userId1})`
    )
    .maybeSingle();

  if (error) {
    console.error('Error finding conversation by participants:', error);
    return null;
  }

  return data?.id ?? null;
}
