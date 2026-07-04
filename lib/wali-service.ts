import { supabase } from '@/lib/supabase';
import { sendNotification } from '@/lib/notification-service';

// ─── Types ─────────────────────────────────────────────────────────

export type WaliRecord = {
  id: string;
  ward_user_id: string;
  name: string;
  relationship: string;
  email: string;
  phone: string | null;
  status: 'pending' | 'confirmed' | 'declined';
  invite_token: string;
  wali_auth_user_id: string | null;
  needs_support: boolean;
  created_at: string;
  updated_at: string;
};

export type CreateWaliData = {
  name: string;
  relationship: string;
  email: string;
  phone?: string;
};

// ─── Service Functions ─────────────────────────────────────────────

export async function createWaliInvite(
  wardUserId: string,
  data: CreateWaliData,
  wardEmail?: string
): Promise<WaliRecord> {
  // Block self-invite
  const inviteeEmail = data.email.toLowerCase().trim();
  if (wardEmail && inviteeEmail === wardEmail.toLowerCase().trim()) {
    throw new Error('You cannot invite yourself as your own wali.');
  }

  // Delete any existing wali record to avoid unique constraint violations
  const { error: deleteError } = await supabase
    .from('walis')
    .delete()
    .eq('ward_user_id', wardUserId);
  console.log('Delete existing wali result:', deleteError ? deleteError.message : 'ok');

  const insertData = {
    ward_user_id: wardUserId,
    name: data.name,
    relationship: data.relationship,
    email: data.email.toLowerCase().trim(),
    phone: data.phone || null,
    status: 'pending' as const,
  };

  const { data: wali, error } = await supabase
    .from('walis')
    .insert(insertData)
    .select()
    .single();

  if (error) {
    console.error('Wali insert error details:', JSON.stringify(error, null, 2));
    console.error('Wali insert data was:', JSON.stringify(insertData, null, 2));
    throw new Error(error.message);
  }

  return wali as WaliRecord;
}

export async function sendWaliInvite(waliId: string): Promise<void> {
  const { error } = await supabase.functions.invoke('send-wali-invite', {
    body: { waliId },
  });

  if (error) {
    console.error('sendWaliInvite error:', error);
    throw new Error('Failed to send invite email');
  }
}

export async function resendWaliInvite(waliId: string): Promise<void> {
  await sendWaliInvite(waliId);
}

export async function getWaliForWard(
  wardUserId: string
): Promise<WaliRecord | null> {
  const { data, error } = await supabase
    .from('walis')
    .select('*')
    .eq('ward_user_id', wardUserId)
    .maybeSingle();

  if (error) {
    console.error('getWaliForWard error:', error);
    return null;
  }

  return data as WaliRecord | null;
}

export async function getWaliByEmail(
  email: string
): Promise<WaliRecord | null> {
  const { data, error } = await supabase
    .from('walis')
    .select('*')
    .eq('email', email.toLowerCase().trim())
    .eq('status', 'pending')
    .maybeSingle();

  if (error) {
    console.error('getWaliByEmail error:', error);
    return null;
  }

  return data as WaliRecord | null;
}

export async function confirmWali(
  waliId: string,
  waliAuthUserId: string
): Promise<void> {
  // Fetch wali record first to get ward_user_id + email for guards and RPC
  const { data: wali } = await supabase
    .from('walis')
    .select('ward_user_id, email')
    .eq('id', waliId)
    .single();

  // Block self-wali (defense in depth)
  if (wali && waliAuthUserId === wali.ward_user_id) {
    throw new Error('You cannot be your own wali.');
  }

  // Block female users from becoming walis
  const { data: acceptorProfile } = await supabase
    .from('profiles')
    .select('gender')
    .eq('id', waliAuthUserId)
    .maybeSingle();

  if (acceptorProfile?.gender === 'female') {
    throw new Error('Women cannot serve as walis in the Islamic marriage process.');
  }

  // Use SECURITY DEFINER RPC to bypass RLS (pending walis have wali_auth_user_id=NULL so direct UPDATE fails)
  const { data: claimed, error: claimError } = await supabase.rpc('claim_wali_invite', {
    wali_email: wali?.email ?? '',
    new_user_id: waliAuthUserId,
  });

  if (claimError || !claimed) {
    console.error('confirmWali claim_wali_invite error:', claimError);
    throw new Error('Failed to confirm wali');
  }

  // Notify the ward (fire-and-forget)
  if (wali?.ward_user_id) {
    sendNotification(wali.ward_user_id, 'wali_confirmed', 'Wali Confirmed', 'Your wali has accepted the invitation', {});
  }
}

export async function declineWali(
  waliId: string,
  waliAuthUserId: string
): Promise<void> {
  // Fetch wali record first to get ward_user_id for notification
  const { data: wali } = await supabase
    .from('walis')
    .select('ward_user_id')
    .eq('id', waliId)
    .single();

  const { error } = await supabase
    .from('walis')
    .update({
      status: 'declined',
      wali_auth_user_id: waliAuthUserId,
    })
    .eq('id', waliId);

  if (error) {
    console.error('declineWali error:', error);
    throw new Error('Failed to decline wali');
  }

  // Notify the ward (fire-and-forget)
  if (wali?.ward_user_id) {
    sendNotification(wali.ward_user_id, 'wali_declined', 'Wali Update', 'Your wali has responded to your invitation', {});
  }
}

export async function hasConfirmedWali(wardUserId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('walis')
    .select('status')
    .eq('ward_user_id', wardUserId)
    .eq('status', 'confirmed')
    .maybeSingle();

  if (error) {
    console.error('hasConfirmedWali error:', error);
    return false;
  }

  return !!data;
}

export async function markNeedsSupport(wardUserId: string): Promise<void> {
  // Check if a wali record already exists
  const existing = await getWaliForWard(wardUserId);

  if (existing) {
    const { error } = await supabase
      .from('walis')
      .update({ needs_support: true })
      .eq('id', existing.id);

    if (error) {
      console.error('markNeedsSupport update error:', error);
      throw new Error('Failed to mark needs support');
    }
  } else {
    const { error } = await supabase
      .from('walis')
      .insert({
        ward_user_id: wardUserId,
        name: 'Pending Support',
        relationship: 'pending',
        email: 'support@zafaf.app',
        status: 'pending',
        needs_support: true,
      });

    if (error) {
      console.error('markNeedsSupport insert error:', error);
      throw new Error('Failed to mark needs support');
    }
  }
}

export async function deleteWali(wardUserId: string): Promise<void> {
  const { error } = await supabase
    .from('walis')
    .delete()
    .eq('ward_user_id', wardUserId);

  if (error) {
    console.error('deleteWali error:', error);
    throw new Error(error.message);
  }
}

export async function updateWaliStatus(
  waliId: string,
  status: 'pending' | 'confirmed' | 'declined'
): Promise<void> {
  const { error } = await supabase
    .from('walis')
    .update({ status })
    .eq('id', waliId);

  if (error) {
    console.error('updateWaliStatus error:', error);
    throw new Error(error.message);
  }
}

export async function fetchWardProfile(
  wardUserId: string
): Promise<{ full_name: string | null; city: string | null } | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('full_name, city')
    .eq('id', wardUserId)
    .single();

  if (error) {
    console.error('fetchWardProfile error:', error);
    return null;
  }

  return data;
}

export async function getWardWaliFields(wardUserId: string): Promise<{
  wali_name: string | null;
  wali_email: string | null;
  wali_phone: string | null;
  wali_relationship: string | null;
} | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('wali_name, wali_email, wali_phone, wali_relationship')
    .eq('id', wardUserId)
    .single();

  if (error) {
    console.error('getWardWaliFields error:', error);
    return null;
  }

  return data;
}
