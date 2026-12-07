-- EVORA — read-only companion links.
--
-- A link is a lens, not an account. It can only ever read, and only through the
-- Netlify function that uses the service role. There is deliberately no SELECT
-- policy for authenticated or anonymous clients: even a signed-in user cannot
-- read another person's links, and no client can read a link by token.
--
-- The public endpoint enforces three things this table only describes:
--   • revoked_at must be null
--   • expires_at must be in the future (when set)
--   • the emitted fields are built from an allow-list, never from the row

create table if not exists public.share_links (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  -- 128 bits of CSPRNG output, URL-safe. Unique so a collision fails loudly.
  token           text not null unique,
  recipient_label text not null default 'Companion',
  permissions     jsonb not null default jsonb_build_object(
                    'cycleDay', true,
                    'phase', true,
                    'nextPeriod', true,
                    'moodTrend', false,
                    'energyTrend', false,
                    'symptoms', false,
                    'notes', false
                  ),
  expires_at      timestamptz,
  revoked_at      timestamptz,
  last_viewed_at  timestamptz,
  created_at      timestamptz not null default now(),

  constraint share_links_token_shape check (token ~ '^[a-z2-9]{16,64}$'),
  constraint share_links_label_length check (char_length(recipient_label) between 1 and 40)
);

create index if not exists share_links_user_idx on public.share_links (user_id, created_at desc);
create index if not exists share_links_active_idx on public.share_links (token)
  where revoked_at is null;

alter table public.share_links enable row level security;

-- She can see and manage her own links. That is the whole policy set.
drop policy if exists share_links_select_own on public.share_links;
create policy share_links_select_own on public.share_links
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists share_links_insert_own on public.share_links;
create policy share_links_insert_own on public.share_links
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists share_links_update_own on public.share_links;
create policy share_links_update_own on public.share_links
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists share_links_delete_own on public.share_links;
create policy share_links_delete_own on public.share_links
  for delete to authenticated
  using (user_id = auth.uid());

comment on table public.share_links is
  'Read-only companion links. No anonymous policy: the only reader is the service-role function.';
comment on column public.share_links.permissions is
  'Which fields the link may expose. notes is always false by design.';

-- ── Resolve a token to a shareable summary ──────────────────────────────
-- SECURITY DEFINER so the function can read across tables, but it is never
-- exposed to anon/authenticated — only the service role may execute it.
create or replace function public.resolve_share_token(p_token text)
returns table (
  user_id uuid,
  recipient_label text,
  permissions jsonb,
  expires_at timestamptz,
  link_id uuid
)
language sql
security definer
set search_path = public
as $$
  select s.user_id, s.recipient_label, s.permissions, s.expires_at, s.id
  from public.share_links s
  where s.token = p_token
    and s.revoked_at is null
    and (s.expires_at is null or s.expires_at > now())
  limit 1;
$$;

revoke all on function public.resolve_share_token(text) from public;
revoke all on function public.resolve_share_token(text) from anon;
revoke all on function public.resolve_share_token(text) from authenticated;
