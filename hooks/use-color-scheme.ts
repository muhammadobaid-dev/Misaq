import { useTheme } from '@/contexts/theme';

/**
 * Returns the effective color scheme ('light' | 'dark') resolved from the
 * user's theme preference (Light / Dark / System) held in ThemeContext.
 */
export function useColorScheme() {
  return useTheme().scheme;
}
