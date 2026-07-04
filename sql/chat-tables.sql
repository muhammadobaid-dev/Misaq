-- =============================================================================
-- Chat System Tables
-- Marriage App — Ta'aruf (Getting to Know) Chat
-- =============================================================================
-- NOTE: Run this SQL in the Supabase SQL Editor (Dashboard > SQL Editor).
-- You can also enable realtime via the Supabase Dashboard:
--   Database > Replication > toggle on the 'messages' table under
--   the supabase_realtime publication.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. FUNCTION: auto-update updated_at column
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- -----------------------------------------------------------------------------
-- 2. TABLE: conversations
--    One row per unique pair of matched users.
--    Includes optional wali (guardian) references and paid-access flags
--    for future monetisation features.
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS conversations (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Participants
  user1_id        UUID        NOT NULL REFERENCES auth.users(id),
  user2_id        UUID        NOT NULL REFERENCES auth.users(id),

  -- Conversation lifecycle
  status          TEXT        NOT NULL DEFAULT 'active'
                              CHECK (status IN ('active', 'closed', 'blocked')),

  -- Wali (guardian) references — nullable, populated when assigned
  wali_user1_id   UUID        REFERENCES auth.users(id),
  wali_user2_id   UUID        REFERENCES auth.users(id),

  -- Payment flags — false until user upgrades beyond the 7-day free period
  paid_user1      BOOLEAN     NOT NULL DEFAULT false,
  paid_user2      BOOLEAN     NOT NULL DEFAULT false,

  -- Timestamps
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Prevent duplicate conversations between the same pair of users
  CONSTRAINT conversations_unique_pair UNIQUE (user1_id, user2_id)
);

-- Auto-update updated_at whenever a conversation row is modified
CREATE TRIGGER conversations_updated_at
  BEFORE UPDATE ON conversations
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;

-- RLS Policy: participants can read their own conversations
CREATE POLICY "conversations_select"
  ON conversations
  FOR SELECT
  USING (
    auth.uid() = user1_id OR auth.uid() = user2_id
  );

-- RLS Policy: either participant may create the conversation row
CREATE POLICY "conversations_insert"
  ON conversations
  FOR INSERT
  WITH CHECK (
    auth.uid() = user1_id OR auth.uid() = user2_id
  );

-- RLS Policy: either participant may update (e.g. status change, payment flag)
CREATE POLICY "conversations_update"
  ON conversations
  FOR UPDATE
  USING (
    auth.uid() = user1_id OR auth.uid() = user2_id
  )
  WITH CHECK (
    auth.uid() = user1_id OR auth.uid() = user2_id
  );


-- -----------------------------------------------------------------------------
-- 3. TABLE: messages
--    Immutable message log.  No UPDATE or DELETE permitted via RLS.
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS messages (
  id                UUID        PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Foreign key — deleting a conversation cascades and removes its messages
  conversation_id   UUID        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,

  -- The authenticated user who sent this message
  sender_id         UUID        NOT NULL REFERENCES auth.users(id),

  -- Message body
  content           TEXT        NOT NULL,

  -- Read receipt — toggled by the recipient
  read              BOOLEAN     NOT NULL DEFAULT false,

  -- Timestamp
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for fast chronological message loading within a conversation
CREATE INDEX IF NOT EXISTS messages_conversation_created_idx
  ON messages (conversation_id, created_at);

-- Enable Row Level Security
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- RLS Policy: a user can read messages only if they are a participant in
-- the conversation (join to conversations to verify membership)
CREATE POLICY "messages_select"
  ON messages
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM conversations c
      WHERE c.id = messages.conversation_id
        AND (c.user1_id = auth.uid() OR c.user2_id = auth.uid())
    )
  );

-- RLS Policy: a user can insert a message only when:
--   (a) sender_id matches their own auth UID, AND
--   (b) they are an actual participant in the target conversation
CREATE POLICY "messages_insert"
  ON messages
  FOR INSERT
  WITH CHECK (
    auth.uid() = sender_id
    AND EXISTS (
      SELECT 1
      FROM conversations c
      WHERE c.id = conversation_id
        AND (c.user1_id = auth.uid() OR c.user2_id = auth.uid())
    )
  );

-- RLS Policy: the OTHER participant (not the sender) can update the read flag.
-- This allows markAsRead to work — the recipient marks incoming messages as read.
CREATE POLICY "messages_update_read"
  ON messages
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1
      FROM conversations c
      WHERE c.id = messages.conversation_id
        AND (c.user1_id = auth.uid() OR c.user2_id = auth.uid())
    )
    AND sender_id != auth.uid()
  )
  WITH CHECK (
    read = true
  );

-- No DELETE policy — messages cannot be deleted by clients.


-- -----------------------------------------------------------------------------
-- 4. REALTIME
--    Enable Postgres logical replication for the messages table so that
--    Supabase Realtime can broadcast new messages to subscribed clients.
--
--    ALTERNATIVE: Toggle this on via the Supabase Dashboard instead:
--      Database > Replication > supabase_realtime publication > messages table
-- -----------------------------------------------------------------------------

ALTER PUBLICATION supabase_realtime ADD TABLE messages;
