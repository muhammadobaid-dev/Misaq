import type { Profile } from '@/types/profile';
import type { WaliRecord } from './wali-service';

/** Snapshot of what `app/(tabs)/profile.tsx` paints — profile row + the
 *  ward's wali record (or null if the user has none assigned). */
export type ProfileCachePayload = {
  profile: Profile;
  waliRecord: WaliRecord | null;
};

let _cached: ProfileCachePayload | null = null;
let _cachedUserId: string | null = null;

/** Returns the cached payload if it belongs to this user, else null. */
export function getCachedProfilePayload(userId: string): ProfileCachePayload | null {
  return _cachedUserId === userId ? _cached : null;
}

/** Stores the most recent successful fetch so the next tab focus is instant. */
export function setCachedProfilePayload(userId: string, payload: ProfileCachePayload): void {
  _cachedUserId = userId;
  _cached = payload;
}

/** Called by forceSignOut so a different user signing in next doesn't see
 *  the prior user's profile + wali data. */
export function clearProfileCache(): void {
  _cached = null;
  _cachedUserId = null;
}
