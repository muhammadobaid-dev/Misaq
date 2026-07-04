import type { Profile } from './profile';

export type MatchStatus = 'pending' | 'accepted' | 'passed' | 'mutual';

export type Match = {
  id: string;
  user_id: string;
  matched_user_id: string;
  status: MatchStatus;
  compatibility_score: number;
  pass_reason: string | null;
  pass_feedback: string | null;
  created_at: string;
  updated_at: string;
};

export type MatchResult = {
  candidate: Profile;
  score: number;
} | null;
