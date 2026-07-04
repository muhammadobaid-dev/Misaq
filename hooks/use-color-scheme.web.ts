import { useTheme } from '@/contexts/theme';

/**
 * Web mirrors native: the effective scheme comes from ThemeContext, which
 * defaults to 'light' until the saved preference loads (handles hydration).
 */
export function useColorScheme() {
  return useTheme().scheme;
}
