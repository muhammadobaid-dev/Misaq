import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

// AsyncStorage uses `window` and breaks Expo web SSR — use localStorage on web.
const authStorage =
  Platform.OS === 'web'
    ? {
        getItem: (key: string) =>
          Promise.resolve(
            typeof window !== 'undefined' ? window.localStorage.getItem(key) : null
          ),
        setItem: (key: string, value: string) => {
          if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
          return Promise.resolve();
        },
        removeItem: (key: string) => {
          if (typeof window !== 'undefined') window.localStorage.removeItem(key);
          return Promise.resolve();
        },
      }
    : AsyncStorage;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: authStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Supabase official React Native pattern:
// Refresh the session token when app returns to foreground.
// This ensures onAuthStateChange fires TOKEN_REFRESHED with
// the latest user data (including email changes confirmed via browser).
// See: https://supabase.com/docs/guides/auth/quickstarts/react-native
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
      // Only force immediate refresh when an email change is pending
      // (avoids TOKEN_REFRESHED events during camera use that dismiss verification modal)
      AsyncStorage.getItem('email_change_pending').then((pending) => {
        if (pending) {
          supabase.auth.refreshSession().catch(() => {});
        }
      }).catch(() => {});
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
