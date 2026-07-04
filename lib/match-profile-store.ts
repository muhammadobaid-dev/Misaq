import type { Profile } from '@/types/profile';

let _profile: Profile | null = null;
let _score: number = 0;
let _needsRefresh = false;

export function setMatchProfile(profile: Profile, score: number) {
  _profile = profile;
  _score = score;
}

export function getMatchProfile(): { profile: Profile | null; score: number } {
  return { profile: _profile, score: _score };
}

export function setMatchNeedsRefresh() {
  _needsRefresh = true;
}

export function consumeMatchNeedsRefresh(): boolean {
  const val = _needsRefresh;
  _needsRefresh = false;
  return val;
}
