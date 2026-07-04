export type Gender = 'male' | 'female';

export type VerificationStatus = 'unverified' | 'pending_review' | 'verified' | 'rejected';

export type WaliStatusValue = 'pending' | 'confirmed' | 'declined' | 'needs_support' | null;

export type AccountStatus = 'active' | 'paused' | 'suspended' | 'banned' | 'deleting';

export type ProfileStatus = {
  current_step: number;
  profile_completed: boolean;
  gender: Gender | null;
  photo_urls: string[] | null;
  verification_status: VerificationStatus;
  wali_status: WaliStatusValue;
  account_status: AccountStatus;
  account_status_until: string | null;
  last_active_role: 'match' | 'wali' | null;
};

export type Profile = {
  id: string;

  // Progress
  current_step: number;
  profile_completed: boolean;

  // Step 1: Basic Info
  full_name: string | null;
  date_of_birth: string | null;
  gender: Gender | null;
  country: string | null;
  city: string | null;
  ethnicity: string | null;
  ethnicity_other: string | null;
  languages: string[];
  nationality: string | null;
  is_revert: boolean | null;

  // Step 2: Religious Info
  sect: string | null;
  practicing_level: string | null;
  prayer_frequency: string | null;
  quran_reading_level: string | null;
  ramadan_fasting: string | null;
  islamic_knowledge: string | null;

  // Step 3: Religious Appearance
  wears_hijab: string | null;
  wears_niqab: string | null;
  beard_style: string | null;
  thobe_wearing: string | null;

  // Step 4: Personal Details
  height_cm: number | null;
  marital_status: string | null;
  has_children: boolean;
  number_of_children: number;
  education_level: string | null;
  education_other: string | null;
  field_of_study: string | null;
  occupation: string | null;
  smoking: string | null;
  willing_to_relocate: string | null;

  // Step 5: About Me
  bio: string | null;
  interests: string[];

  // Step 6: Marriage Intentions
  marriage_timeline: string | null;
  polygamy_view: string | null;
  wife_working_view: string | null;
  living_arrangement: string | null;
  marriage_plans_female: string | null;

  // Step 7: Preferences
  pref_age_min: number | null;
  pref_age_max: number | null;
  pref_ethnicities: string[];
  pref_sect: string | null;
  pref_religiousness: string | null;
  pref_location: string | null;
  pref_country: string | null;
  dealbreakers: string | null;
  desired_qualities: string | null;

  // Step 8: Wali (females only)
  wali_name: string | null;
  wali_phone: string | null;
  wali_email: string | null;
  wali_relationship: string | null;
  family_approval: string | null;

  // Photos
  photo_urls: string[];

  // Verification
  verification_status: VerificationStatus;
  selfie_url: string | null;
  id_document_url: string | null;

  // Location verification
  gps_country: string | null;
  gps_lat: number | null;
  gps_lng: number | null;
  id_country: string | null;
  location_flag: string | null; // null | 'partial' | 'full'
  location_verified: boolean;

  // Timestamps
  created_at: string;
  updated_at: string;
};
