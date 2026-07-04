-- Cross-role fix: Allow authenticated users to see pending wali invites addressed to their email
-- Without this, fetchProfile's pendingWaliInvite detection silently returns null for cross-role users
CREATE POLICY "authenticated_select_own_pending_invite"
ON walis
FOR SELECT
TO authenticated
USING (
  status = 'pending' 
  AND wali_auth_user_id IS NULL 
  AND email = (SELECT email FROM auth.users WHERE id = auth.uid())
);
