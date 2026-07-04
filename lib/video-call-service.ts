import Constants from 'expo-constants';
import { supabase } from '@/lib/supabase';
import { sendNotification } from '@/lib/notification-service';

// ─── Types ─────────────────────────────────────────────────────────

export type VideoCall = {
  id: string;
  conversation_id: string;
  caller_id: string;
  callee_id: string;
  status: 'ringing' | 'active' | 'ended' | 'missed' | 'declined';
  started_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  caller_paid: boolean;
  callee_paid: boolean;
  created_at: string;
};

// ─── Helpers ───────────────────────────────────────────────────────

export function isExpoGo(): boolean {
  return Constants.appOwnership === 'expo';
}

async function getProfileName(userId: string): Promise<string> {
  const { data } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', userId)
    .single();
  return data?.full_name ?? 'Someone';
}

async function getConfirmedWali(
  wardUserId: string
): Promise<{ wali_auth_user_id: string } | null> {
  const { data } = await supabase
    .from('walis')
    .select('wali_auth_user_id')
    .eq('ward_user_id', wardUserId)
    .eq('status', 'confirmed')
    .maybeSingle();
  return data?.wali_auth_user_id ? data : null;
}

async function notifyWalis(
  callerId: string,
  calleeId: string,
  message: string
): Promise<void> {
  const [callerWali, calleeWali] = await Promise.all([
    getConfirmedWali(callerId),
    getConfirmedWali(calleeId),
  ]);

  const notifications: Promise<void>[] = [];

  if (callerWali?.wali_auth_user_id) {
    notifications.push(
      sendNotification(
        callerWali.wali_auth_user_id,
        'account_warning' as any,
        'Video Call',
        message,
        {}
      )
    );
  }

  if (calleeWali?.wali_auth_user_id) {
    notifications.push(
      sendNotification(
        calleeWali.wali_auth_user_id,
        'account_warning' as any,
        'Video Call',
        message,
        {}
      )
    );
  }

  await Promise.allSettled(notifications);
}

// ─── Service Functions ─────────────────────────────────────────────

export async function initiateCall(
  conversationId: string,
  callerId: string,
  calleeId: string
): Promise<VideoCall> {
  const { data, error } = await supabase
    .from('video_calls')
    .insert({
      conversation_id: conversationId,
      caller_id: callerId,
      callee_id: calleeId,
      status: 'ringing',
    })
    .select()
    .single();

  if (error) {
    console.error('initiateCall error:', error);
    throw new Error('Failed to initiate call');
  }

  // Fetch names for notifications
  const [callerName, calleeName] = await Promise.all([
    getProfileName(callerId),
    getProfileName(calleeId),
  ]);

  // Notify callee
  try {
    await sendNotification(
      calleeId,
      'new_message' as any,
      'Incoming Call',
      `${callerName} is calling you`,
      { type: 'video_call', callId: data.id, conversationId }
    );
  } catch {
    // Non-critical
  }

  // Notify walis
  try {
    await notifyWalis(
      callerId,
      calleeId,
      `${callerName} is about to have a video call with ${calleeName}`
    );
  } catch {
    // Non-critical
  }

  return data as VideoCall;
}

export async function acceptCall(callId: string): Promise<VideoCall> {
  const { data, error } = await supabase
    .from('video_calls')
    .update({
      status: 'active',
      started_at: new Date().toISOString(),
    })
    .eq('id', callId)
    .select()
    .single();

  if (error) {
    console.error('acceptCall error:', error);
    throw new Error('Failed to accept call');
  }

  return data as VideoCall;
}

export async function declineCall(callId: string): Promise<VideoCall> {
  const { data, error } = await supabase
    .from('video_calls')
    .update({ status: 'declined' })
    .eq('id', callId)
    .select()
    .single();

  if (error) {
    console.error('declineCall error:', error);
    throw new Error('Failed to decline call');
  }

  return data as VideoCall;
}

export async function endCall(callId: string): Promise<VideoCall> {
  // Fetch current record to read started_at
  const { data: current, error: fetchError } = await supabase
    .from('video_calls')
    .select('*')
    .eq('id', callId)
    .single();

  if (fetchError || !current) {
    console.error('endCall fetch error:', fetchError);
    throw new Error('Failed to fetch call record');
  }

  const durationSeconds = current.started_at
    ? Math.floor((Date.now() - new Date(current.started_at).getTime()) / 1000)
    : 0;

  const { data, error } = await supabase
    .from('video_calls')
    .update({
      status: 'ended',
      ended_at: new Date().toISOString(),
      duration_seconds: durationSeconds,
    })
    .eq('id', callId)
    .select()
    .single();

  if (error) {
    console.error('endCall update error:', error);
    throw new Error('Failed to end call');
  }

  // Notify walis about completed call
  try {
    const [callerName, calleeName] = await Promise.all([
      getProfileName(current.caller_id),
      getProfileName(current.callee_id),
    ]);
    const minutes = Math.ceil(durationSeconds / 60);
    await notifyWalis(
      current.caller_id,
      current.callee_id,
      `${callerName} had a video call with ${calleeName}. Duration: ${minutes} minute${minutes !== 1 ? 's' : ''}`
    );
  } catch {
    // Non-critical
  }

  return data as VideoCall;
}

export async function missedCall(callId: string): Promise<VideoCall> {
  const { data, error } = await supabase
    .from('video_calls')
    .update({ status: 'missed' })
    .eq('id', callId)
    .select()
    .single();

  if (error) {
    console.error('missedCall error:', error);
    throw new Error('Failed to mark call as missed');
  }

  return data as VideoCall;
}

export async function getActiveCall(
  conversationId: string,
  userId: string
): Promise<VideoCall | null> {
  const { data, error } = await supabase
    .from('video_calls')
    .select('*')
    .eq('conversation_id', conversationId)
    .eq('status', 'ringing')
    .eq('callee_id', userId)
    .maybeSingle();

  if (error) {
    console.error('getActiveCall error:', error);
    return null;
  }

  return data as VideoCall | null;
}

export function subscribeToIncomingCalls(
  conversationId: string,
  userId: string,
  callback: (call: VideoCall) => void
): () => void {
  const channel = supabase
    .channel(`video_calls:${conversationId}:${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'video_calls',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload) => {
        const call = payload.new as VideoCall;
        if (call.callee_id === userId) {
          callback(call);
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
