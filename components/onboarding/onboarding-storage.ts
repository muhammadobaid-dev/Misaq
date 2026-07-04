import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'misaq_onboarding_seen';

export async function getOnboardingSeen(): Promise<boolean> {
  try {
    const v = await AsyncStorage.getItem(KEY);
    return v === 'true';
  } catch {
    return false;
  }
}

export async function setOnboardingSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, 'true');
  } catch {
    // Non-fatal: worst case the user sees onboarding once more.
  }
}
