-- Phase 2: Role switching support
ALTER TABLE profiles 
  ADD COLUMN IF NOT EXISTS last_active_role TEXT DEFAULT 'match' 
  CHECK (last_active_role IN ('match', 'wali'));
