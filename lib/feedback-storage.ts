import AsyncStorage from '@react-native-async-storage/async-storage';

const PASS_COUNT_KEY = 'match_pass_count';

export async function getPassCount(): Promise<number> {
  const val = await AsyncStorage.getItem(PASS_COUNT_KEY);
  return val ? parseInt(val, 10) : 0;
}

export async function incrementPassCount(): Promise<number> {
  const current = await getPassCount();
  const next = current + 1;
  await AsyncStorage.setItem(PASS_COUNT_KEY, String(next));
  return next;
}

/**
 * Show feedback on first 5 passes, then every 3rd pass after that.
 */
export function shouldShowFeedback(count: number): boolean {
  const next = count + 1; // count is the current count before this pass
  if (next <= 5) return true;
  return next % 3 === 0;
}
