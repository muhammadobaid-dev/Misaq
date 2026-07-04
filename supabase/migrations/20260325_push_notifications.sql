-- Push Notification System Tables
-- Run this in Supabase SQL Editor or via CLI

-- ─── push_tokens ────────────────────────────────────────────────────

create table if not exists push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  expo_push_token text not null,
  device_id text,
  platform text check (platform in ('ios', 'android', 'web')),
  enabled boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(user_id, expo_push_token)
);

alter table push_tokens enable row level security;

create policy "Users manage own tokens"
  on push_tokens for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ─── notifications ──────────────────────────────────────────────────

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  type text not null check (type in ('new_message', 'mutual_match', 'wali_confirmed', 'wali_declined', 'strong_match')),
  title text not null,
  body text not null,
  data jsonb default '{}',
  sent boolean default false,
  read boolean default false,
  created_at timestamptz default now()
);

alter table notifications enable row level security;

create policy "Users read own notifications"
  on notifications for select
  using (auth.uid() = user_id);

create policy "Users update own notifications"
  on notifications for update
  using (auth.uid() = user_id);

-- ─── notification_preferences on profiles ───────────────────────────

alter table profiles add column if not exists notification_preferences jsonb
  default '{"new_message": true, "mutual_match": true, "wali_confirmed": true, "wali_declined": true, "strong_match": true}'::jsonb;
