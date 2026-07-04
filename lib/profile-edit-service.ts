import { supabase } from './supabase';
import type { Profile } from '@/types/profile';

// ─── Field Category Constants ──────────────────────────────────────

export const CATEGORY_A_FIELDS = ['full_name', 'date_of_birth'] as const;

export const CATEGORY_B_FIELDS = [
  'bio', 'desired_qualities', 'dealbreakers',
  'pref_age_min', 'pref_age_max', 'pref_ethnicities', 'pref_sect',
  'pref_religiousness', 'pref_location', 'pref_country',
  'interests', 'marriage_timeline', 'polygamy_view', 'wife_working_view',
  'living_arrangement', 'marriage_plans_female',
] as const;

export const CATEGORY_D_FIELDS = [] as const;

// ─── Types ─────────────────────────────────────────────────────────

export type FieldCategories = {
  hasA: boolean;
  hasB: boolean;
  hasC: boolean;
  aFields: string[];
  bFields: string[];
  cFields: string[];
};

export type SaveResult = {
  success: boolean;
  requiresReverification: boolean;
  matchesInvalidated: boolean;
  error?: string;
};

// ─── Field Categorization ──────────────────────────────────────────

const categoryASet = new Set<string>(CATEGORY_A_FIELDS);
const categoryBSet = new Set<string>(CATEGORY_B_FIELDS);
const categoryDSet = new Set<string>(CATEGORY_D_FIELDS);

export function categorizeDirtyFields(
  dirtyFields: Record<string, boolean | object>,
): FieldCategories {
  const aFields: string[] = [];
  const bFields: string[] = [];
  const cFields: string[] = [];

  for (const key of Object.keys(dirtyFields)) {
    if (categoryDSet.has(key)) continue; // locked fields, skip
    if (categoryASet.has(key)) {
      aFields.push(key);
    } else if (categoryBSet.has(key)) {
      bFields.push(key);
    } else {
      cFields.push(key);
    }
  }

  return {
    hasA: aFields.length > 0,
    hasB: bFields.length > 0,
    hasC: cFields.length > 0,
    aFields,
    bFields,
    cFields,
  };
}

// ─── Save Functions ────────────────────────────────────────────────

export async function saveProfileChanges(
  userId: string,
  changedData: Partial<Profile>,
  categories: FieldCategories,
): Promise<SaveResult> {
  const updatePayload: Record<string, unknown> = { ...changedData };

  // Category A: trigger re-verification
  if (categories.hasA) {
    updatePayload.verification_status = 'unverified';
    updatePayload.selfie_url = null;
  }

  const { error } = await supabase
    .from('profiles')
    .update(updatePayload)
    .eq('id', userId);

  if (error) {
    return {
      success: false,
      requiresReverification: false,
      matchesInvalidated: false,
      error: error.message,
    };
  }

  // Category B: invalidate pending (accepted) matches
  if (categories.hasB) {
    await invalidatePendingMatches(userId);
  }

  return {
    success: true,
    requiresReverification: categories.hasA,
    matchesInvalidated: categories.hasB,
  };
}

async function invalidatePendingMatches(userId: string): Promise<void> {
  // Delete one-sided interests (status='accepted') where this user was involved
  await supabase
    .from('matches')
    .delete()
    .eq('user_id', userId)
    .eq('status', 'accepted');

  await supabase
    .from('matches')
    .delete()
    .eq('matched_user_id', userId)
    .eq('status', 'accepted');
}

// ─── Photo Change Detection ───────────────────────────────────────

export function trackPhotoChanges(
  originalUrls: string[],
  currentUrls: string[],
): boolean {
  if (originalUrls.length !== currentUrls.length) return true;
  return originalUrls.some((url, i) => url !== currentUrls[i]);
}
