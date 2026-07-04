-- Migration: Add new profile columns for FIX 3, 5, 7
-- Run this in Supabase SQL Editor before testing

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS ethnicity_other TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS education_other TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS marriage_plans_female TEXT;
