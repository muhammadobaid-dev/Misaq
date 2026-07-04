import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useColorScheme as useRNColorScheme, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemePreference = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'misaq_theme_preference';

type ThemeContextValue = {
  /** The user's stored preference. */
  preference: ThemePreference;
  /** The effective resolved scheme to render with. */
  scheme: 'light' | 'dark';
  /** Persist and apply a new preference. */
  setThemePreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // OS scheme is only consulted when the preference is 'system'.
  const osScheme = useRNColorScheme();
  const [preference, setPreference] = useState<ThemePreference>('light');
  const [isReady, setIsReady] = useState(false);

  // Load the saved preference once on mount.
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          setPreference(saved);
        }
      })
      .finally(() => setIsReady(true));
  }, []);

  const setThemePreference = useCallback((next: ThemePreference) => {
    setPreference(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {
      // Non-fatal: the in-memory preference still applies for this session.
    });
  }, []);

  const scheme: 'light' | 'dark' =
    preference === 'system' ? (osScheme ?? 'light') : preference;

  const value = useMemo(
    () => ({ preference, scheme, setThemePreference }),
    [preference, scheme, setThemePreference]
  );

  // Gate render until the saved preference has loaded, so dark-mode users
  // never see a light→dark flash on cold start.
  if (!isReady) {
    return <View style={{ flex: 1, backgroundColor: '#FFFFFF' }} />;
  }

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
