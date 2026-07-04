import { File } from 'expo-file-system';
import { supabase } from './supabase';
import { getOtherParticipant, Message } from './chat-service';
import { sendNotification } from './notification-service';

const BUCKET = 'voice-messages';

// Signed URL cache: path → { url, expiresAt }
const urlCache = new Map<string, { url: string; expiresAt: number }>();

// ─── Upload ─────────────────────────────────────────────────────────

async function uploadVoiceMessage(
  uri: string,
  senderId: string,
  conversationId: string
): Promise<string> {
  console.log('[VoiceService] uploadVoiceMessage START, uri:', uri);

  const file = new File(uri);
  console.log('[VoiceService] File created from uri');

  const arrayBuffer = await file.arrayBuffer();
  console.log('[VoiceService] arrayBuffer size:', arrayBuffer.byteLength);

  const path = `${senderId}/${conversationId}/${Date.now()}.m4a`;
  console.log('[VoiceService] upload path:', path);

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, arrayBuffer, { contentType: 'audio/mp4', upsert: false });

  if (error) {
    console.error('[VoiceService] Upload ERROR:', JSON.stringify(error));
    throw new Error(`Upload failed: ${error.message}`);
  }

  console.log('[VoiceService] Upload SUCCESS, path:', path);
  return path;
}

// ─── Send (upload → moderate → insert or delete) ────────────────────

export async function sendVoiceMessage(
  conversationId: string,
  senderId: string,
  audioUri: string,
  durationSeconds: number
): Promise<{ message: Message | null; blocked: boolean; reason?: string }> {
  console.log('[VoiceService] sendVoiceMessage START', { conversationId, senderId, audioUri, durationSeconds });

  // 1. Upload audio
  console.log('[VoiceService] Step 1: Uploading audio...');
  const storagePath = await uploadVoiceMessage(audioUri, senderId, conversationId);
  console.log('[VoiceService] Step 1 DONE: storagePath =', storagePath);

  // 2. Call moderation Edge Function
  console.log('[VoiceService] Step 2: Calling moderation Edge Function...');
  const { data: moderationResult, error: fnError } = await supabase.functions.invoke(
    'moderate-voice-message',
    { body: { storagePath, senderId, conversationId } }
  );
  console.log('[VoiceService] Step 2 DONE: fnError =', fnError, 'moderationResult =', JSON.stringify(moderationResult));

  if (fnError) {
    console.error('[VoiceService] Moderation function ERROR:', JSON.stringify(fnError));
    // Fail closed — delete audio and block
    await supabase.storage.from(BUCKET).remove([storagePath]);
    return { message: null, blocked: true, reason: 'moderation_error' };
  }

  const { allowed, reason, transcript } = moderationResult as {
    allowed: boolean;
    reason?: string;
    transcript?: string;
  };
  console.log('[VoiceService] Moderation result: allowed =', allowed, 'reason =', reason);

  // 3a. Blocked — delete audio from storage
  if (!allowed) {
    console.log('[VoiceService] Message BLOCKED, deleting audio. Reason:', reason);
    await supabase.storage.from(BUCKET).remove([storagePath]);
    return { message: null, blocked: true, reason };
  }

  // 3b. Allowed — insert message
  console.log('[VoiceService] Step 3: Inserting message into DB...');
  const { data: msg, error: insertError } = await supabase
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: senderId,
      content: 'Voice message',
      message_type: 'voice',
      audio_url: storagePath,
      audio_duration_seconds: durationSeconds,
      transcript: transcript ?? null,
    })
    .select()
    .single();

  if (insertError) {
    console.error('[VoiceService] Step 3 INSERT ERROR:', JSON.stringify(insertError));
    return { message: null, blocked: false };
  }
  console.log('[VoiceService] Step 3 DONE: message inserted, id =', msg?.id);

  // Update conversation timestamp
  await supabase
    .from('conversations')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', conversationId);

  // Fire-and-forget push notification
  getOtherParticipant(conversationId, senderId).then((recipientId) => {
    if (recipientId) {
      sendNotification(recipientId, 'new_message' as any, 'Voice Message', 'You received a voice message', {
        conversationId,
      });
    }
  });

  console.log('[VoiceService] sendVoiceMessage COMPLETE — success');
  return { message: msg as Message, blocked: false };
}

// ─── Signed URL (cached) ────────────────────────────────────────────

export async function getSignedAudioUrl(storagePath: string): Promise<string> {
  const cached = urlCache.get(storagePath);
  const now = Date.now();

  // Return cached if still valid (5 min buffer before expiry)
  if (cached && cached.expiresAt - now > 5 * 60 * 1000) {
    return cached.url;
  }

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, 3600); // 1 hour

  if (error || !data?.signedUrl) {
    console.error('Signed URL error:', error);
    throw new Error('Failed to get audio URL');
  }

  urlCache.set(storagePath, {
    url: data.signedUrl,
    expiresAt: now + 3600 * 1000,
  });

  return data.signedUrl;
}
