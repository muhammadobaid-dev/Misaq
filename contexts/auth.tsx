import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { DevSettings } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { clearConversationsCache } from '@/lib/chat-service';
import { clearProfileCache } from '@/lib/profile-cache';
import { clearWaliChatsCache, clearWaliOverviewCache } from '@/lib/wali-dashboard-service';
import type { ProfileStatus, WaliStatusValue } from '@/types/profile';

type WaliAuthRecord = {
  id: string;
  ward_user_id: string;
  name: string;
  relationship: string;
  photo_url: string | null;
  wali_verification_status: string | null;
};

type AuthContextType = {
  session: Session | null;
  user: User | null;
  isLoading: boolean;
  profile: ProfileStatus | null;
  profileLoading: boolean;
  refreshProfile: () => Promise<void>;
  forceSignOut: () => Promise<void>;
  pendingWaliInvite: string | null;
  isWali: boolean;
  waliRecord: WaliAuthRecord | null;
  currentRole: 'match' | 'wali';
  hasWaliRole: boolean;
  isMatch: boolean;
  switchRole: () => Promise<'match' | 'wali'>;
};

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  isLoading: true,
  profile: null,
  profileLoading: true,
  refreshProfile: async () => {},
  forceSignOut: async () => {},
  pendingWaliInvite: null,
  isWali: false,
  waliRecord: null,
  currentRole: 'match',
  hasWaliRole: false,
  isMatch: false,
  switchRole: async () => 'match' as const,
});

async function fetchWaliStatus(userId: string): Promise<WaliStatusValue> {
  const { data } = await supabase
    .from('walis')
    .select('status, needs_support')
    .eq('ward_user_id', userId)
    .maybeSingle();

  if (!data) return null;
  if (data.needs_support) return 'needs_support';
  return data.status as WaliStatusValue;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [profile, setProfile] = useState<ProfileStatus | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [pendingWaliInvite, setPendingWaliInvite] = useState<string | null>(null);
  const [isWali, setIsWali] = useState(false);
  const [waliRecord, setWaliRecord] = useState<WaliAuthRecord | null>(null);
  const [currentRole, setCurrentRole] = useState<'match' | 'wali'>('match');
  const previousEmailRef = useRef<string | null>(null);

  const fetchProfile = useCallback(async (userId: string, userEmail?: string) => {
    setProfileLoading(true);

    // Check if this user is a confirmed wali
    const { data: waliData } = await supabase
      .from('walis')
      .select('id, ward_user_id, name, relationship, photo_url, wali_verification_status')
      .eq('wali_auth_user_id', userId)
      .eq('status', 'confirmed')
      .maybeSingle();
    setIsWali(!!waliData);
    setWaliRecord(waliData);

    const { data, error } = await supabase
      .from('profiles')
      .select('current_step, profile_completed, gender, photo_urls, verification_status, account_status, account_status_until, last_active_role')
      .eq('id', userId)
      .single();

    if (data && !error) {
      // Auto-reactivation: if paused/suspended and restriction has expired, reactivate
      if (
        data.account_status &&
        data.account_status !== 'active' &&
        data.account_status !== 'banned' &&
        data.account_status !== 'deleting' &&
        data.account_status_until &&
        new Date(data.account_status_until) < new Date()
      ) {
        await supabase
          .from('profiles')
          .update({ account_status: 'active', account_status_until: null })
          .eq('id', userId);
        data.account_status = 'active';
        data.account_status_until = null;
      }

      const waliStatus = await fetchWaliStatus(userId);
      setProfile({
        current_step: data.current_step,
        profile_completed: data.profile_completed,
        gender: data.gender,
        photo_urls: data.photo_urls,
        verification_status: data.verification_status ?? 'unverified',
        wali_status: waliStatus,
        account_status: data.account_status ?? 'active',
        account_status_until: data.account_status_until ?? null,
        last_active_role: data.last_active_role ?? null,
      });

      // Determine current role from saved preference
      const savedRole = data.last_active_role ?? 'match';
      const matchCompleted = !!data.profile_completed;
      const effectiveRole = (savedRole === 'wali' && !!waliData) ? 'wali'
        : (!!waliData && !matchCompleted) ? 'wali'  // wali-only user → force wali
        : 'match';
      setCurrentRole(effectiveRole);
    } else {
      // Profile may not exist yet (trigger delay) — retry once
      await new Promise((r) => setTimeout(r, 500));
      const retry = await supabase
        .from('profiles')
        .select('current_step, profile_completed, gender, photo_urls, verification_status, account_status, account_status_until, last_active_role')
        .eq('id', userId)
        .single();

      if (retry.data) {
        const waliStatus = await fetchWaliStatus(userId);
        setProfile({
          current_step: retry.data.current_step,
          profile_completed: retry.data.profile_completed,
          gender: retry.data.gender,
          photo_urls: retry.data.photo_urls,
          verification_status: retry.data.verification_status ?? 'unverified',
          wali_status: waliStatus,
          account_status: retry.data.account_status ?? 'active',
          account_status_until: retry.data.account_status_until ?? null,
          last_active_role: retry.data.last_active_role ?? null,
        });

        const savedRole = retry.data.last_active_role ?? 'match';
        const matchCompleted = !!retry.data.profile_completed;
        const effectiveRole = (savedRole === 'wali' && !!waliData) ? 'wali'
          : (!!waliData && !matchCompleted) ? 'wali'  // wali-only user → force wali
          : 'match';
        setCurrentRole(effectiveRole);
      } else {
        setProfile(null);
        // No profile at all — if user has a wali role, force wali
        if (waliData) setCurrentRole('wali');
      }
    }
    // Check for pending wali invite (must resolve before routing)
    // Uses SECURITY DEFINER RPC to bypass RLS (authenticated users can't read pending walis by email directly)
    if (userEmail) {
      const { data: pendingInviteId } = await supabase.rpc('check_pending_wali_invite', {
        p_email: userEmail.toLowerCase(),
      });
      setPendingWaliInvite(pendingInviteId ?? null);
    } else {
      setPendingWaliInvite(null);
    }

    setProfileLoading(false);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session?.user?.id) {
      await fetchProfile(session.user.id, session.user.email);
    }
  }, [session?.user?.id, session?.user?.email, fetchProfile]);

  // Derived state
  const hasWaliRole = isWali;
  const isMatch = !!profile && !!profile.profile_completed;

  const switchRole = useCallback(async (): Promise<'match' | 'wali'> => {
    const newRole = currentRole === 'match' ? 'wali' : 'match';
    // Persist to DB first so refreshProfile reads the new value
    if (session?.user?.id) {
      await supabase.from('profiles').update({ last_active_role: newRole }).eq('id', session.user.id);
    }
    // Full profile refresh — updates all state (isWali, waliRecord, profile, currentRole)
    // This triggers _layout.tsx to re-evaluate all branches and swap the Stack tree
    await refreshProfile();
    return newRole;
  }, [currentRole, session?.user?.id, refreshProfile]);

  const forceSignOut = useCallback(async () => {
    console.log('[Auth] forceSignOut called');

    // ─── Synchronous, instant — drives the UI transition this frame ───
    // Clearing session here is what re-renders the root layout to the auth
    // Stack; the user lands on Welcome in the next frame. Everything below
    // runs in the background while the user is already on /welcome.
    setSession(null);
    setProfile(null);
    setProfileLoading(false);
    setIsWali(false);
    setWaliRecord(null);
    setPendingWaliInvite(null);
    setCurrentRole('match');
    // Critical: clear the previous-email ref so the next sign-in (even with a
    // different account) doesn't trigger the email-change detector at the
    // onAuthStateChange handler, which would otherwise reset the newly-signed-in
    // user's verification_status + selfie_url in the profiles table.
    previousEmailRef.current = null;
    // Defence in depth — module-level caches wiped so the next user can't
    // see the prior user's data. The user-id key on each cache already
    // prevents cross-user reads, but explicit clears are cheap.
    clearConversationsCache();
    clearProfileCache();
    clearWaliOverviewCache();
    clearWaliChatsCache();

    // ─── Background cleanup (fire-and-forget, non-blocking) ───────────
    (async () => {
      try {
        await supabase.auth.signOut();
      } catch (e) {
        console.log('[Auth] supabase.signOut exception (background, non-blocking):', e);
      }

      try {
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        const allKeys = await AsyncStorage.getAllKeys();
        const authKeys = allKeys.filter((k: string) =>
          k.includes('supabase') || k.includes('sb-') || k.toLowerCase().includes('auth'),
        );
        if (authKeys.length > 0) await AsyncStorage.multiRemove(authKeys);
      } catch (e) {
        console.error('[Auth] AsyncStorage clear failed (background, non-blocking):', e);
      }

      // Reload last — by now the user has been on /welcome for ~500 ms;
      // reload remounts everything fresh so any lingering in-memory state
      // is fully gone.
      try {
        if (__DEV__ && DevSettings && typeof DevSettings.reload === 'function') {
          DevSettings.reload();
        } else {
          try {
            const Updates = require('expo-updates');
            if (Updates && typeof Updates.reloadAsync === 'function') {
              Updates.reloadAsync();
            }
          } catch {
            // expo-updates not available in this build — state reset above is sufficient.
          }
        }
      } catch (e) {
        console.error('[Auth] Reload failed (background, non-blocking):', e);
      }
    })();
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      previousEmailRef.current = s?.user?.email ?? null;
      if (s?.user?.id) {
        fetchProfile(s.user.id, s.user.email);
      } else {
        setProfileLoading(false);
      }
      setIsLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, s) => {
        console.log('[Auth] onAuthStateChange:', event, s ? 'session exists' : 'no session');

        if (event === 'SIGNED_OUT') {
          console.log('[Auth] SIGNED_OUT — clearing all state');
          setSession(null);
          setProfile(null);
          setProfileLoading(false);
          setIsWali(false);
          setWaliRecord(null);
          setPendingWaliInvite(null);
          setCurrentRole('match');
          return;
        }

        // Detect email change (for Change Email flow)
        if (s?.user) {
          const newEmail = s.user.email ?? null;
          const oldEmail = previousEmailRef.current;
          if (newEmail && oldEmail && newEmail !== oldEmail) {
            console.log('[Auth] USER_UPDATED — email changed from', oldEmail, 'to', newEmail);
            const userId = s.user.id;
            (async () => {
              try {
                // Sync walis.email if this user is a wali (0 rows = not a wali, harmless)
                const { error: waliErr } = await supabase
                  .from('walis')
                  .update({ email: newEmail })
                  .eq('wali_auth_user_id', userId);
                if (waliErr) console.log('[Auth] Wali email sync skipped:', waliErr.message);

                // Reset verification status + clear selfie (matches Category A behavior)
                await supabase
                  .from('profiles')
                  .update({ verification_status: 'unverified', selfie_url: null })
                  .eq('id', userId);

                console.log('[Auth] Email change synced — verification reset');
                // Stop polling — email change confirmed
                await AsyncStorage.removeItem('email_change_pending');
                console.log('[Auth] Email change polling flag cleared');
              } catch (err) {
                console.error('[Auth] USER_UPDATED handler error:', err);
              }
            })();
          }
        }

        // Track current email for next USER_UPDATED comparison
        previousEmailRef.current = s?.user?.email ?? null;

        setSession(s);
        if (s?.user?.id) {
          fetchProfile(s.user.id, s.user.email);
        } else {
          setProfile(null);
          setProfileLoading(false);
          setIsWali(false);
          setWaliRecord(null);
          setPendingWaliInvite(null);
          setCurrentRole('match');
        }
      }
    );

    return () => subscription.unsubscribe();
  }, [fetchProfile]);

  // Poll for email changes confirmed on another device
  useEffect(() => {
    let intervalId: ReturnType<typeof setInterval> | null = null;

    async function checkAndStartPolling() {
      try {
        const pending = await AsyncStorage.getItem('email_change_pending');
        if (!pending) return;

        // Safety timeout: stop polling after 24 hours
        const requestedAt = parseInt(pending, 10);
        if (Date.now() - requestedAt > 24 * 60 * 60 * 1000) {
          await AsyncStorage.removeItem('email_change_pending');
          return;
        }

        console.log('[Auth] Email change pending — starting poll');
        intervalId = setInterval(async () => {
          try {
            // Check if flag was cleared (email change detected by another path)
            const stillPending = await AsyncStorage.getItem('email_change_pending');
            if (!stillPending) {
              console.log('[Auth] Email change resolved — stopping poll');
              if (intervalId) clearInterval(intervalId);
              intervalId = null;
              return;
            }

            // Safety timeout check inside interval too
            const ts = parseInt(stillPending, 10);
            if (Date.now() - ts > 24 * 60 * 60 * 1000) {
              console.log('[Auth] Email change poll timed out (24h)');
              await AsyncStorage.removeItem('email_change_pending');
              if (intervalId) clearInterval(intervalId);
              intervalId = null;
              return;
            }

            console.log('[Auth] Polling refreshSession for email change...');
            await supabase.auth.refreshSession();
            // If email changed, onAuthStateChange will fire and the existing
            // handler will detect it via previousEmailRef comparison
          } catch (err) {
            // Silent — might be offline
            console.log('[Auth] Poll refresh failed (non-blocking):', err);
          }
        }, 30000); // Every 30 seconds
      } catch (err) {
        console.log('[Auth] Poll setup error:', err);
      }
    }

    checkAndStartPolling();

    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [session]); // Re-run when session changes (catches sign-out clearing the interval)

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        isLoading,
        profile,
        profileLoading,
        refreshProfile,
        forceSignOut,
        pendingWaliInvite,
        isWali,
        waliRecord,
        currentRole,
        hasWaliRole,
        isMatch,
        switchRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
