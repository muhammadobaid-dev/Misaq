-- Bug 4 + Bug 2 Session B Phase 1: Duplicate account prevention columns
-- Adds id_document_hash (SHA-256 of ID image bytes) and rekognition_face_id
-- (AWS Rekognition face ID from IndexFaces) to both profiles and walis tables.

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS id_document_hash TEXT,
  ADD COLUMN IF NOT EXISTS rekognition_face_id TEXT;

ALTER TABLE walis
  ADD COLUMN IF NOT EXISTS id_document_hash TEXT,
  ADD COLUMN IF NOT EXISTS rekognition_face_id TEXT;

CREATE INDEX IF NOT EXISTS idx_profiles_id_document_hash 
  ON profiles(id_document_hash) 
  WHERE id_document_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_walis_id_document_hash 
  ON walis(id_document_hash) 
  WHERE id_document_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_rekognition_face_id 
  ON profiles(rekognition_face_id) 
  WHERE rekognition_face_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_walis_rekognition_face_id 
  ON walis(rekognition_face_id) 
  WHERE rekognition_face_id IS NOT NULL;
