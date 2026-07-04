-- Bug 13 RLS fix: Allow anon role to look up confirmed walis for sign-in pre-check
-- Without this policy, the wali sign-in screen's pre-check query returns null
-- for real walis because the anon role can only see pending walis by default.

CREATE POLICY "anon_select_confirmed_walis"
ON walis
FOR SELECT
TO anon
USING (status = 'confirmed' AND wali_auth_user_id IS NOT NULL);
