import { z } from 'zod';
import type { Gender } from '@/types/profile';

// ─── Option Constants ───────────────────────────────────────────────

export const GENDER_OPTIONS = [
  { label: 'Male', value: 'male' },
  { label: 'Female', value: 'female' },
] as const;

export const ETHNICITY_OPTIONS = [
  { label: 'Arab', value: 'arab' },
  { label: 'South Asian', value: 'south_asian' },
  { label: 'Pakistani', value: 'pakistani' },
  { label: 'Indian', value: 'indian' },
  { label: 'Bangladeshi', value: 'bangladeshi' },
  { label: 'Turkish', value: 'turkish' },
  { label: 'Kurdish', value: 'kurdish' },
  { label: 'African', value: 'african' },
  { label: 'North African / Maghreb', value: 'north_african_maghreb' },
  { label: 'East Asian', value: 'east_asian' },
  { label: 'Southeast Asian', value: 'southeast_asian' },
  { label: 'Central Asian', value: 'central_asian' },
  { label: 'European', value: 'european' },
  { label: 'Caribbean', value: 'caribbean' },
  { label: 'Latino / Hispanic', value: 'latino_hispanic' },
  { label: 'Afghan', value: 'afghan' },
  { label: 'Iranian / Persian', value: 'iranian_persian' },
  { label: 'Mixed', value: 'mixed' },
  { label: 'Other', value: 'other' },
] as const;

export const LANGUAGE_OPTIONS = [
  { label: 'Arabic', value: 'arabic' },
  { label: 'English', value: 'english' },
  { label: 'Urdu', value: 'urdu' },
  { label: 'Hindi', value: 'hindi' },
  { label: 'Turkish', value: 'turkish' },
  { label: 'Malay', value: 'malay' },
  { label: 'Indonesian', value: 'indonesian' },
  { label: 'Bengali', value: 'bengali' },
  { label: 'Farsi', value: 'farsi' },
  { label: 'French', value: 'french' },
  { label: 'Somali', value: 'somali' },
  { label: 'Swahili', value: 'swahili' },
  { label: 'Pashto', value: 'pashto' },
  { label: 'Punjabi', value: 'punjabi' },
  { label: 'Spanish', value: 'spanish' },
  { label: 'German', value: 'german' },
  { label: 'Other', value: 'other' },
] as const;

export const SECT_OPTIONS = [
  { label: 'Sunni', value: 'sunni' },
  { label: 'Shia', value: 'shia' },
  { label: 'Ibadi', value: 'ibadi' },
  { label: 'Ahmadi', value: 'ahmadi' },
  { label: 'Just Muslim', value: 'just_muslim' },
  { label: 'Other', value: 'other' },
] as const;

export const PRACTICING_LEVEL_OPTIONS = [
  { label: 'Very practicing', value: 'very_practicing' },
  { label: 'Moderately practicing', value: 'moderately_practicing' },
  { label: 'Somewhat practicing', value: 'somewhat_practicing' },
  { label: 'Not very practicing', value: 'not_very_practicing' },
] as const;

export const PRAYER_FREQUENCY_OPTIONS = [
  { label: 'All 5 daily prayers', value: 'all_five' },
  { label: 'Most prayers', value: 'most_prayers' },
  { label: 'Occasionally', value: 'occasionally' },
  { label: 'Jummah only', value: 'jummah_only' },
  { label: 'Rarely', value: 'rarely' },
] as const;

export const QURAN_READING_OPTIONS = [
  { label: 'Fluent with Tajweed', value: 'fluent_tajweed' },
  { label: 'Can read Arabic', value: 'can_read_arabic' },
  { label: 'Learning to read', value: 'learning' },
  { label: 'Read translation only', value: 'translation_only' },
] as const;

export const RAMADAN_FASTING_OPTIONS = [
  { label: 'Always', value: 'always' },
  { label: 'Most days', value: 'most_days' },
  { label: 'Sometimes', value: 'sometimes' },
  { label: 'No', value: 'no' },
] as const;

export const ISLAMIC_KNOWLEDGE_OPTIONS = [
  { label: 'Actively studying', value: 'actively_studying' },
  { label: 'Self-learning', value: 'self_learning' },
  { label: 'Casual', value: 'casual' },
  { label: 'Not currently', value: 'not_currently' },
] as const;

// Step 3 options
export const HIJAB_OPTIONS = [
  { label: 'Yes, always', value: 'yes_always' },
  { label: 'Sometimes', value: 'sometimes' },
  { label: 'Not yet but planning to', value: 'planning_to' },
  { label: 'No', value: 'no' },
] as const;

export const NIQAB_OPTIONS = [
  { label: 'Yes', value: 'yes' },
  { label: 'No', value: 'no' },
] as const;

export const BEARD_OPTIONS = [
  { label: 'Yes, full sunnah', value: 'full_sunnah' },
  { label: 'Yes, trimmed', value: 'trimmed' },
  { label: 'Sometimes', value: 'sometimes' },
  { label: 'No', value: 'no' },
] as const;

export const THOBE_OPTIONS = [
  { label: 'Regularly', value: 'regularly' },
  { label: 'On Jummah/Eid', value: 'jummah_eid' },
  { label: 'Rarely', value: 'rarely' },
  { label: 'No', value: 'no' },
] as const;

// Step 4 options
export const MARITAL_STATUS_OPTIONS = [
  { label: 'Never married', value: 'never_married' },
  { label: 'Divorced', value: 'divorced' },
  { label: 'Widowed', value: 'widowed' },
] as const;

export const EDUCATION_OPTIONS = [
  { label: 'High school', value: 'high_school' },
  { label: 'Bachelors', value: 'bachelors' },
  { label: 'Masters', value: 'masters' },
  { label: 'PhD', value: 'phd' },
  { label: 'Islamic seminary / Alim course', value: 'islamic_seminary' },
  { label: 'Other', value: 'other' },
] as const;

export const SMOKING_OPTIONS = [
  { label: 'Never', value: 'never' },
  { label: 'Occasionally', value: 'occasionally' },
  { label: 'Trying to quit', value: 'trying_to_quit' },
  { label: 'Yes', value: 'yes' },
] as const;

export const RELOCATE_OPTIONS = [
  { label: 'Yes', value: 'yes' },
  { label: 'Maybe', value: 'maybe' },
  { label: 'No', value: 'no' },
] as const;

// Step 5 options
export const INTEREST_OPTIONS = [
  { label: 'Reading', value: 'reading' },
  { label: 'Cooking', value: 'cooking' },
  { label: 'Travelling', value: 'travelling' },
  { label: 'Sports', value: 'sports' },
  { label: 'Fitness', value: 'fitness' },
  { label: 'Gaming', value: 'gaming' },
  { label: 'Nature', value: 'nature' },
  { label: 'Volunteering', value: 'volunteering' },
  { label: 'Learning Arabic', value: 'learning_arabic' },
  { label: 'Quran study', value: 'quran_study' },
  { label: 'Calligraphy', value: 'calligraphy' },
  { label: 'Photography', value: 'photography' },
  { label: 'Art & Design', value: 'art_design' },
  { label: 'Tech', value: 'tech' },
  { label: 'Business', value: 'business' },
  { label: 'Gardening', value: 'gardening' },
  { label: 'Hiking', value: 'hiking' },
  { label: 'Swimming', value: 'swimming' },
  { label: 'Other', value: 'other' },
] as const;

// Step 6 options
export const MARRIAGE_TIMELINE_OPTIONS = [
  { label: 'ASAP', value: 'asap' },
  { label: 'Within 6 months', value: 'within_6_months' },
  { label: 'Within 1 year', value: 'within_1_year' },
  { label: '1-2 years', value: '1_2_years' },
  { label: 'No rush', value: 'no_rush' },
] as const;

export const MALE_POLYGAMY_OPTIONS = [
  { label: 'Open to it', value: 'open' },
  { label: 'Not interested', value: 'not_interested' },
  { label: 'Only if first wife agrees', value: 'if_first_wife_agrees' },
] as const;

export const FEMALE_POLYGAMY_OPTIONS = [
  { label: 'Yes', value: 'yes' },
  { label: 'No', value: 'no' },
  { label: 'Depends', value: 'depends' },
] as const;

export const MALE_WIFE_WORKING_OPTIONS = [
  { label: 'Her choice', value: 'her_choice' },
  { label: 'Prefer yes', value: 'prefer_yes' },
  { label: 'Prefer no', value: 'prefer_no' },
] as const;

export const FEMALE_WIFE_WORKING_OPTIONS = [
  { label: 'Yes', value: 'yes' },
  { label: 'No', value: 'no' },
  { label: 'Part-time only', value: 'part_time_only' },
  { label: 'Open to discussion', value: 'open_to_discussion' },
] as const;

export const MALE_LIVING_ARRANGEMENT_OPTIONS = [
  { label: 'Own place', value: 'own_place' },
  { label: 'With my family', value: 'with_family' },
  { label: 'Open to discussion', value: 'open_to_discussion' },
] as const;

export const FEMALE_LIVING_ARRANGEMENT_OPTIONS = [
  { label: 'Yes', value: 'yes' },
  { label: 'Temporarily until we can move out', value: 'temporarily' },
  { label: 'No - prefer own place', value: 'no_prefer_own_place' },
  { label: 'Open to discussion', value: 'open_to_discussion' },
] as const;

export const MARRIAGE_PLANS_FEMALE_OPTIONS = [
  { label: 'Continue working', value: 'continue_working' },
  { label: 'Continue studying', value: 'continue_studying' },
  { label: 'Focus on homemaking', value: 'focus_homemaking' },
  { label: 'Both working and studying', value: 'both_working_studying' },
  { label: 'Open to discussion', value: 'open_to_discussion' },
] as const;

// Step 7 options
export const PREF_LOCATION_OPTIONS = [
  { label: 'Same city', value: 'same_city' },
  { label: 'Same country', value: 'same_country' },
  { label: 'Anywhere', value: 'anywhere' },
  { label: 'Willing to relocate', value: 'willing_to_relocate' },
  { label: 'Specific country', value: 'specific_country' },
] as const;

export const COUNTRY_OPTIONS = [
  { label: 'United Kingdom', value: 'GB' },
  { label: 'United States', value: 'US' },
  { label: 'Canada', value: 'CA' },
  { label: 'Australia', value: 'AU' },
  { label: 'Saudi Arabia', value: 'SA' },
  { label: 'UAE', value: 'AE' },
  { label: 'Qatar', value: 'QA' },
  { label: 'Kuwait', value: 'KW' },
  { label: 'Bahrain', value: 'BH' },
  { label: 'Oman', value: 'OM' },
  { label: 'Egypt', value: 'EG' },
  { label: 'Jordan', value: 'JO' },
  { label: 'Turkey', value: 'TR' },
  { label: 'Malaysia', value: 'MY' },
  { label: 'Indonesia', value: 'ID' },
  { label: 'Pakistan', value: 'PK' },
  { label: 'Bangladesh', value: 'BD' },
  { label: 'India', value: 'IN' },
  { label: 'Nigeria', value: 'NG' },
  { label: 'Somalia', value: 'SO' },
  { label: 'Morocco', value: 'MA' },
  { label: 'Algeria', value: 'DZ' },
  { label: 'France', value: 'FR' },
  { label: 'Germany', value: 'DE' },
  { label: 'Netherlands', value: 'NL' },
  { label: 'Sweden', value: 'SE' },
  { label: 'South Africa', value: 'ZA' },
  { label: 'Other', value: 'other' },
] as const;

// Step 8 options
export const WALI_RELATIONSHIP_OPTIONS = [
  { label: 'Father', value: 'father' },
  { label: 'Brother', value: 'brother' },
  { label: 'Uncle', value: 'uncle' },
  { label: 'Grandfather', value: 'grandfather' },
  { label: 'Other Male Relative', value: 'other' },
] as const;

export const FAMILY_APPROVAL_OPTIONS = [
  { label: 'Yes', value: 'yes' },
  { label: "They're aware", value: 'aware' },
  { label: 'Not yet', value: 'not_yet' },
] as const;

// ─── Zod Schemas ────────────────────────────────────────────────────

export const step1Schema = z.object({
  full_name: z.string().min(1, 'Full name is required'),
  date_of_birth: z.string().min(1, 'Date of birth is required'),
  gender: z.enum(['male', 'female'], { message: 'Gender is required' }),
  country: z.string().min(1, 'Country is required'),
  city: z.string().min(1, 'City is required'),
  ethnicity: z.string().min(1, 'Ethnicity is required'),
  ethnicity_other: z.string().optional(),
  languages: z.array(z.string()).min(1, 'Select at least one language'),
  nationality: z.string().min(1, 'Nationality is required').refine(
    (val) => ['GB','US','CA','AU','SA','AE','QA','KW','BH','OM','EG','JO','TR','MY','ID','PK','BD','IN','NG','SO','MA','DZ','FR','DE','NL','SE','ZA','other'].includes(val),
    { message: 'Please select a valid nationality' }
  ),
  is_revert: z.boolean(),
}).refine(
  (data) => data.ethnicity !== 'other' || (data.ethnicity_other && data.ethnicity_other.length > 0),
  { message: 'Please specify your ethnicity', path: ['ethnicity_other'] }
);

export const step2Schema = z.object({
  sect: z.string().min(1, 'Required'),
  practicing_level: z.string().min(1, 'Required'),
  prayer_frequency: z.string().min(1, 'Required'),
  quran_reading_level: z.string().min(1, 'Required'),
  ramadan_fasting: z.string().min(1, 'Required'),
  islamic_knowledge: z.string().min(1, 'Required'),
});

export function createStep3Schema(gender: Gender) {
  if (gender === 'female') {
    return z.object({
      wears_hijab: z.string().min(1, 'Required'),
      wears_niqab: z.string().min(1, 'Required'),
    });
  }
  return z.object({
    beard_style: z.string().min(1, 'Required'),
    thobe_wearing: z.string().min(1, 'Required'),
  });
}

export const step4Schema = z.object({
  height_cm: z.number().min(100, 'Enter a valid height').max(250, 'Enter a valid height'),
  marital_status: z.string().min(1, 'Required'),
  has_children: z.boolean(),
  number_of_children: z.number().min(0),
  education_level: z.string().min(1, 'Required'),
  education_other: z.string().optional(),
  field_of_study: z.string().min(1, 'Required'),
  occupation: z.string().min(1, 'Required'),
  smoking: z.string().min(1, 'Required'),
  willing_to_relocate: z.string().min(1, 'Required'),
}).refine(
  (data) => !data.has_children || data.number_of_children >= 1,
  { message: 'Enter the number of children', path: ['number_of_children'] }
).refine(
  (data) => data.education_level !== 'other' || (data.education_other && data.education_other.length > 0),
  { message: 'Please specify your education', path: ['education_other'] }
);

export const step5Schema = z.object({
  bio: z.string().min(50, 'Please write at least 50 characters about yourself').max(300, 'Maximum 300 characters'),
  interests: z.array(z.string()).min(1, 'Select at least one interest'),
});

export function createStep6Schema(gender: Gender) {
  const base = {
    marriage_timeline: z.string().min(1, 'Required'),
    polygamy_view: z.string().min(1, 'Required'),
    wife_working_view: z.string().min(1, 'Required'),
    living_arrangement: z.string().min(1, 'Required'),
  };

  if (gender === 'female') {
    return z.object({
      ...base,
      marriage_plans_female: z.string().min(1, 'Required'),
    });
  }

  return z.object(base);
}

export const step7Schema = z.object({
  pref_age_min: z.number().min(18, 'Minimum age is 18').max(80),
  pref_age_max: z.number().min(18).max(80, 'Maximum age is 80'),
  pref_ethnicities: z.array(z.string()).min(1, 'Select at least one preference'),
  pref_sect: z.string().min(1, 'Required'),
  pref_religiousness: z.string().min(1, 'Required'),
  pref_location: z.string().min(1, 'Required'),
  pref_country: z.string().optional(),
  dealbreakers: z.string().min(20, 'Please write at least 20 characters about your dealbreakers').max(150, 'Maximum 150 characters'),
  desired_qualities: z.string().min(30, 'Please write at least 30 characters about the qualities you want').max(200, 'Maximum 200 characters'),
}).refine((data) => data.pref_age_max >= data.pref_age_min, {
  message: 'Max age must be greater than or equal to min age',
  path: ['pref_age_max'],
}).refine(
  (data) => data.pref_location !== 'specific_country' || (data.pref_country && data.pref_country.length > 0),
  { message: 'Please select a country', path: ['pref_country'] }
);

export const step8Schema = z.object({
  wali_name: z.string().min(1, 'Wali name is required'),
  wali_country_code: z.string().min(1, 'Country code is required'),
  wali_phone_number: z
    .string()
    .min(7, 'Phone number must be at least 7 digits')
    .max(15, 'Phone number must be at most 15 digits')
    .regex(/^\d+$/, 'Phone number must contain only digits'),
  wali_email: z
    .string()
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address')
    .or(z.literal(''))
    .optional(),
  wali_relationship: z.string().min(1, 'Required'),
  family_approval: z.string().min(1, 'Required'),
});

// ─── Types inferred from schemas ────────────────────────────────────

export type Step1Data = z.infer<typeof step1Schema>;
export type Step2Data = z.infer<typeof step2Schema>;
export type Step4Data = z.infer<typeof step4Schema>;
export type Step5Data = z.infer<typeof step5Schema>;
export type Step7Data = z.infer<typeof step7Schema>;
export type Step8Data = z.infer<typeof step8Schema>;

// ─── Step route mapping ─────────────────────────────────────────────

export const STEP_SLUGS = [
  'basic',
  'religion',
  'appearance',
  'personal',
  'about',
  'intentions',
  'preferences',
  'wali',
  'photo',
] as const;

export function getStepRoute(step: number): string {
  return `/(profile-setup)/step-${step}-${STEP_SLUGS[step - 1]}`;
}
