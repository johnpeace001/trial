-- ════════════════════════════════════════════════════════════════════════
--  EVORA — schema, row-level security and private storage
--  Run in the Supabase SQL editor, or `supabase db push`.
--  Every personal table is owned by auth.uid() and protected by RLS.
-- ════════════════════════════════════════════════════════════════════════

create extension if not exists "pgcrypto";

-- ── Enumerations ────────────────────────────────────────────────────────
do $$ begin
  create type flow_intensity as enum ('light', 'medium', 'heavy');
exception when duplicate_object then null; end $$;

do $$ begin
  create type cycle_regularity as enum ('regular', 'irregular', 'unknown');
exception when duplicate_object then null; end $$;

do $$ begin
  create type privacy_level as enum ('gentle', 'detailed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type notification_kind as enum ('period_reminder', 'test', 'welcome');
exception when duplicate_object then null; end $$;

do $$ begin
  create type notification_status as enum ('scheduled', 'sending', 'sent', 'failed', 'cancelled', 'skipped');
exception when duplicate_object then null; end $$;

-- ── Shared updated_at trigger ──────────────────────────────────────────
create or replace function public.evora_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ════════════════════════════════════════════════════════════════════════
--  profiles
-- ════════════════════════════════════════════════════════════════════════
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  preferred_name text not null default 'Friend' check (char_length(preferred_name) between 1 and 40),
  avatar_url text,
  avatar_path text,
  timezone text not null default 'UTC',
  regularity cycle_regularity not null default 'unknown',
  typical_cycle_length int check (typical_cycle_length is null or typical_cycle_length between 15 and 90),
  typical_period_length int check (typical_period_length is null or typical_period_length between 1 and 14),
  last_period_start date,
  onboarded boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.evora_touch_updated_at();

-- ════════════════════════════════════════════════════════════════════════
--  cycle_entries — one row per period (or spotting episode)
-- ════════════════════════════════════════════════════════════════════════
create table if not exists public.cycle_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  start_date date not null,
  end_date date,
  flow flow_intensity not null default 'medium',
  is_spotting boolean not null default false,
  notes text check (notes is null or char_length(notes) <= 800),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint cycle_dates_ordered check (end_date is null or end_date >= start_date),
  constraint cycle_reasonable_length check (end_date is null or end_date - start_date <= 20),
  constraint cycle_not_future check (start_date <= current_date + 1)
);

create index if not exists cycle_entries_user_start_idx
  on public.cycle_entries (user_id, start_date desc);

drop trigger if exists cycle_entries_touch on public.cycle_entries;
create trigger cycle_entries_touch before update on public.cycle_entries
  for each row execute function public.evora_touch_updated_at();

-- ════════════════════════════════════════════════════════════════════════
--  daily_logs — one row per calendar day
-- ════════════════════════════════════════════════════════════════════════
create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  mood text check (mood is null or mood in ('radiant','calm','tender','low','irritable','anxious')),
  energy smallint check (energy is null or energy between 1 and 5),
  cramps smallint check (cramps is null or cramps between 0 and 4),
  pain smallint check (pain is null or pain between 0 and 5),
  headache boolean not null default false,
  bloating boolean not null default false,
  acne boolean not null default false,
  breast_tenderness boolean not null default false,
  symptoms text[] not null default '{}',
  flow text check (flow is null or flow in ('none','light','medium','heavy')),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, log_date)
);

create index if not exists daily_logs_user_date_idx
  on public.daily_logs (user_id, log_date desc);

drop trigger if exists daily_logs_touch on public.daily_logs;
create trigger daily_logs_touch before update on public.daily_logs
  for each row execute function public.evora_touch_updated_at();

-- ════════════════════════════════════════════════════════════════════════
--  notification_preferences — exactly one row per user
-- ════════════════════════════════════════════════════════════════════════
create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reminders_enabled boolean not null default true,
  lead_time_hours int not null default 24 check (lead_time_hours between 24 and 72),
  privacy_level privacy_level not null default 'gentle',
  quiet_hours_start int check (quiet_hours_start is null or quiet_hours_start between 0 and 23),
  quiet_hours_end int check (quiet_hours_end is null or quiet_hours_end between 0 and 23),
  timezone text not null default 'UTC',
  push_enabled boolean not null default false,
  reminder_hour int not null default 9 check (reminder_hour between 0 and 23),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists notification_preferences_touch on public.notification_preferences;
create trigger notification_preferences_touch before update on public.notification_preferences
  for each row execute function public.evora_touch_updated_at();

-- ════════════════════════════════════════════════════════════════════════
--  push_subscriptions — one row per device endpoint
-- ════════════════════════════════════════════════════════════════════════
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  device_label text,
  is_active boolean not null default true,
  failure_count int not null default 0,
  last_success_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id) where is_active;

-- ════════════════════════════════════════════════════════════════════════
--  scheduled_notifications — the reminder ledger
--   dedupe_key is UNIQUE: a reminder can never be inserted twice.
-- ════════════════════════════════════════════════════════════════════════
create table if not exists public.scheduled_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind notification_kind not null default 'period_reminder',
  target_date date,
  send_at timestamptz not null,
  status notification_status not null default 'scheduled',
  dedupe_key text not null unique,
  title text,
  body text,
  sent_at timestamptz,
  error text,
  attempts int not null default 0,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists scheduled_notifications_due_idx
  on public.scheduled_notifications (send_at) where status = 'scheduled';

create index if not exists scheduled_notifications_user_idx
  on public.scheduled_notifications (user_id, send_at desc);

-- ════════════════════════════════════════════════════════════════════════
--  Row Level Security
-- ════════════════════════════════════════════════════════════════════════
alter table public.profiles enable row level security;
alter table public.cycle_entries enable row level security;
alter table public.daily_logs enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.scheduled_notifications enable row level security;

-- profiles: a user reads/updates only her own row; can insert her own row.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using (auth.uid() = id);

-- cycle_entries
drop policy if exists "cycles_select_own" on public.cycle_entries;
create policy "cycles_select_own" on public.cycle_entries
  for select using (auth.uid() = user_id);

drop policy if exists "cycles_insert_own" on public.cycle_entries;
create policy "cycles_insert_own" on public.cycle_entries
  for insert with check (auth.uid() = user_id);

drop policy if exists "cycles_update_own" on public.cycle_entries;
create policy "cycles_update_own" on public.cycle_entries
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "cycles_delete_own" on public.cycle_entries;
create policy "cycles_delete_own" on public.cycle_entries
  for delete using (auth.uid() = user_id);

-- daily_logs
drop policy if exists "logs_select_own" on public.daily_logs;
create policy "logs_select_own" on public.daily_logs
  for select using (auth.uid() = user_id);

drop policy if exists "logs_insert_own" on public.daily_logs;
create policy "logs_insert_own" on public.daily_logs
  for insert with check (auth.uid() = user_id);

drop policy if exists "logs_update_own" on public.daily_logs;
create policy "logs_update_own" on public.daily_logs
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "logs_delete_own" on public.daily_logs;
create policy "logs_delete_own" on public.daily_logs
  for delete using (auth.uid() = user_id);

-- notification_preferences
drop policy if exists "prefs_select_own" on public.notification_preferences;
create policy "prefs_select_own" on public.notification_preferences
  for select using (auth.uid() = user_id);

drop policy if exists "prefs_upsert_own" on public.notification_preferences;
create policy "prefs_upsert_own" on public.notification_preferences
  for insert with check (auth.uid() = user_id);

drop policy if exists "prefs_update_own" on public.notification_preferences;
create policy "prefs_update_own" on public.notification_preferences
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- push_subscriptions
drop policy if exists "push_select_own" on public.push_subscriptions;
create policy "push_select_own" on public.push_subscriptions
  for select using (auth.uid() = user_id);

drop policy if exists "push_insert_own" on public.push_subscriptions;
create policy "push_insert_own" on public.push_subscriptions
  for insert with check (auth.uid() = user_id);

drop policy if exists "push_update_own" on public.push_subscriptions;
create policy "push_update_own" on public.push_subscriptions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "push_delete_own" on public.push_subscriptions;
create policy "push_delete_own" on public.push_subscriptions
  for delete using (auth.uid() = user_id);

-- scheduled_notifications: the browser may READ its history. Writes are
-- performed exclusively by the service-role scheduler (which bypasses RLS).
drop policy if exists "scheduled_select_own" on public.scheduled_notifications;
create policy "scheduled_select_own" on public.scheduled_notifications
  for select using (auth.uid() = user_id);

-- ════════════════════════════════════════════════════════════════════════
--  New-user bootstrap: a profile + notification preferences row
-- ════════════════════════════════════════════════════════════════════════
create or replace function public.evora_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  display_name text;
begin
  display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'preferred_name'), ''),
    nullif(trim(split_part(coalesce(new.email, ''), '@', 1)), ''),
    'Friend'
  );

  insert into public.profiles (id, email, preferred_name)
  values (new.id, new.email, left(display_name, 40))
  on conflict (id) do nothing;

  insert into public.notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists evora_on_auth_user_created on auth.users;
create trigger evora_on_auth_user_created
  after insert on auth.users
  for each row execute function public.evora_handle_new_user();

-- ════════════════════════════════════════════════════════════════════════
--  Private storage for personalised launch portraits
--    Objects are addressed as  <user_id>/<filename>
-- ════════════════════════════════════════════════════════════════════════
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  false,
  10 * 1024 * 1024,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 10 * 1024 * 1024,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "avatars_read_own" on storage.objects;
create policy "avatars_read_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_insert_own" on storage.objects;
create policy "avatars_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_update_own" on storage.objects;
create policy "avatars_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_delete_own" on storage.objects;
create policy "avatars_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
