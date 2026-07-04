-- Report, Block & Warning/Ban System
-- Run this in Supabase SQL Editor

-- ─── reports ────────────────────────────────────────────────────────

create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id),
  reported_user_id uuid not null references auth.users(id),
  reason text not null check (reason in (
    'fake_profile', 'inappropriate_behavior', 'suspected_married',
    'harassment', 'spam', 'inappropriate_photos', 'contact_info_sharing', 'other'
  )),
  description text,
  evidence_type text,
  evidence_id text,
  status text default 'pending' check (status in (
    'pending', 'reviewing', 'resolved_warning', 'resolved_ban', 'resolved_dismissed'
  )),
  admin_notes text,
  created_at timestamptz default now()
);

alter table reports enable row level security;

create policy "Users insert own reports"
  on reports for insert
  with check (auth.uid() = reporter_id);

create policy "Users read own reports"
  on reports for select
  using (auth.uid() = reporter_id);

-- ─── warnings ───────────────────────────────────────────────────────

create table if not exists warnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  warning_level integer not null,
  reason text not null,
  report_id uuid references reports(id),
  action_taken text not null,
  action_expires_at timestamptz,
  appealed boolean default false,
  appeal_text text,
  appeal_status text check (appeal_status in ('pending', 'upheld', 'reversed')),
  created_at timestamptz default now()
);

alter table warnings enable row level security;

create policy "Users read own warnings"
  on warnings for select
  using (auth.uid() = user_id);

create policy "Users update own warnings for appeal"
  on warnings for update
  using (auth.uid() = user_id);

-- ─── blocked_users ──────────────────────────────────────────────────

create table if not exists blocked_users (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references auth.users(id),
  blocked_user_id uuid not null references auth.users(id),
  created_at timestamptz default now(),
  unique(blocker_id, blocked_user_id)
);

alter table blocked_users enable row level security;

create policy "Users manage own blocks"
  on blocked_users for all
  using (auth.uid() = blocker_id)
  with check (auth.uid() = blocker_id);

-- ─── profiles additions ─────────────────────────────────────────────

alter table profiles add column if not exists account_status text
  default 'active' check (account_status in ('active', 'paused', 'suspended', 'banned'));

alter table profiles add column if not exists account_status_until timestamptz;

alter table profiles add column if not exists warning_count integer default 0;

-- ─── update notifications type constraint for account warnings ──────

alter table notifications drop constraint if exists notifications_type_check;
alter table notifications add constraint notifications_type_check
  check (type in ('new_message', 'mutual_match', 'wali_confirmed', 'wali_declined', 'strong_match', 'account_warning'));
