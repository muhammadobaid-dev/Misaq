// AsyncStorage-backed state for passing context between screens.
// Module-level variables reset when Expo Go re-evaluates modules
// (e.g., camera opens → app backgrounds → modules re-init).
// AsyncStorage persists across those transitions.

import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'misaq_verification_source';

export async function setVerificationSource(source: string): Promise<void> {
  await AsyncStorage.setItem(KEY, source);
}

export async function getVerificationSource(): Promise<string | null> {
  return AsyncStorage.getItem(KEY);
}

export async function clearVerificationSource(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}
