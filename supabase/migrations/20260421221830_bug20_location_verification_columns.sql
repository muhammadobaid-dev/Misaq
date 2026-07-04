-- Bug 20: Location verification columns
-- gps_country: ISO code from device GPS at signup
-- gps_lat/gps_lng: raw GPS coordinates
-- id_country: ISO code extracted from ID document OCR during verification
-- location_flag: null (not checked) | 'partial' (one mismatch) | 'full' (both mismatch)
-- location_verified: true when both GPS and ID country match typed country

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS gps_country TEXT,
  ADD COLUMN IF NOT EXISTS gps_lat NUMERIC,
  ADD COLUMN IF NOT EXISTS gps_lng NUMERIC,
  ADD COLUMN IF NOT EXISTS id_country TEXT,
  ADD COLUMN IF NOT EXISTS location_flag TEXT,
  ADD COLUMN IF NOT EXISTS location_verified BOOLEAN DEFAULT false;
