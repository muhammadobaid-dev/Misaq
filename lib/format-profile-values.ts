import type { Gender } from '@/types/profile';
import {
  GENDER_OPTIONS,
  ETHNICITY_OPTIONS,
  SECT_OPTIONS,
  PRACTICING_LEVEL_OPTIONS,
  PRAYER_FREQUENCY_OPTIONS,
  QURAN_READING_OPTIONS,
  ISLAMIC_KNOWLEDGE_OPTIONS,
  HIJAB_OPTIONS,
  NIQAB_OPTIONS,
  BEARD_OPTIONS,
  THOBE_OPTIONS,
  MARITAL_STATUS_OPTIONS,
  EDUCATION_OPTIONS,
  SMOKING_OPTIONS,
  RELOCATE_OPTIONS,
  INTEREST_OPTIONS,
  MARRIAGE_TIMELINE_OPTIONS,
  MALE_POLYGAMY_OPTIONS,
  FEMALE_POLYGAMY_OPTIONS,
  MALE_WIFE_WORKING_OPTIONS,
  FEMALE_WIFE_WORKING_OPTIONS,
  MALE_LIVING_ARRANGEMENT_OPTIONS,
  FEMALE_LIVING_ARRANGEMENT_OPTIONS,
  COUNTRY_OPTIONS,
} from './profile-schemas';

// Thin facade over the OPTIONS constants in profile-schemas.ts.
// Single source of truth for human-readable labels — the same labels the
// profile-setup wizard shows when the user picks a value.

type OptionList = readonly { readonly label: string; readonly value: string }[];

/** Generic resolver: value → label. Falls back to title-cased underscore-replace
 *  for any unknown value so users never see a raw `snake_case` blob. */
function labelFor(options: OptionList, value: string | null | undefined): string | null {
  if (!value) return null;
  const found = options.find((o) => o.value === value);
  if (found) return found.label;
  return value
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

// ─── Per-field formatters ──────────────────────────────────────────
// Each returns null when the source value is empty — callers can declare
// every possible row and let DetailRow skip the null ones.

export const formatGender = (v?: string | null) => labelFor(GENDER_OPTIONS, v);

export const formatEthnicity = (v?: string | null, other?: string | null) =>
  other?.trim() || labelFor(ETHNICITY_OPTIONS, v);

export const formatSect = (v?: string | null) => labelFor(SECT_OPTIONS, v);
export const formatPracticing = (v?: string | null) => labelFor(PRACTICING_LEVEL_OPTIONS, v);
export const formatPrayer = (v?: string | null) => labelFor(PRAYER_FREQUENCY_OPTIONS, v);
export const formatQuran = (v?: string | null) => labelFor(QURAN_READING_OPTIONS, v);
export const formatIslamicKnowledge = (v?: string | null) => labelFor(ISLAMIC_KNOWLEDGE_OPTIONS, v);
export const formatHijab = (v?: string | null) => labelFor(HIJAB_OPTIONS, v);
export const formatNiqab = (v?: string | null) => labelFor(NIQAB_OPTIONS, v);
export const formatBeard = (v?: string | null) => labelFor(BEARD_OPTIONS, v);
export const formatThobe = (v?: string | null) => labelFor(THOBE_OPTIONS, v);
export const formatMaritalStatus = (v?: string | null) => labelFor(MARITAL_STATUS_OPTIONS, v);

export const formatEducation = (v?: string | null, other?: string | null) =>
  other?.trim() || labelFor(EDUCATION_OPTIONS, v);

export const formatSmoking = (v?: string | null) => labelFor(SMOKING_OPTIONS, v);
export const formatRelocate = (v?: string | null) => labelFor(RELOCATE_OPTIONS, v);
export const formatTimeline = (v?: string | null) => labelFor(MARRIAGE_TIMELINE_OPTIONS, v);
export const formatCountry = (v?: string | null) => labelFor(COUNTRY_OPTIONS, v);

/** Interests can be free-form ("custom:My Hobby"); strip the prefix when present. */
export function formatInterest(value: string): string {
  if (value.startsWith('custom:')) return value.slice(7);
  return labelFor(INTEREST_OPTIONS, value) ?? value;
}

// ─── Gender-aware fields ───────────────────────────────────────────
// Polygamy / wife-working / living-arrangement each have a male and female
// option set with different copy.

export function formatPolygamy(v: string | null | undefined, gender: Gender | null) {
  return labelFor(gender === 'female' ? FEMALE_POLYGAMY_OPTIONS : MALE_POLYGAMY_OPTIONS, v);
}

export function formatWifeWorking(v: string | null | undefined, gender: Gender | null) {
  return labelFor(gender === 'female' ? FEMALE_WIFE_WORKING_OPTIONS : MALE_WIFE_WORKING_OPTIONS, v);
}

export function formatLivingArrangement(v: string | null | undefined, gender: Gender | null) {
  return labelFor(
    gender === 'female' ? FEMALE_LIVING_ARRANGEMENT_OPTIONS : MALE_LIVING_ARRANGEMENT_OPTIONS,
    v,
  );
}

/** Height in cm, with ft/in shown in parens — premium touch over a bare number. */
export function formatHeight(cm: number | null | undefined): string | null {
  if (cm == null) return null;
  const totalIn = cm / 2.54;
  const ft = Math.floor(totalIn / 12);
  const inches = Math.round(totalIn - ft * 12);
  return `${cm} cm (${ft}'${inches}")`;
}
