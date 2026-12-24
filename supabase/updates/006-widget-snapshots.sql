-- Ember update 006: synced widget snapshots for iPhone Scriptable widgets (and any external widget).
-- Run after 005, in Supabase → SQL Editor. Safe to run again.

create table if not exists public.widget_snapshots (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  token      uuid not null unique default gen_random_uuid(),
  payload    jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.widget_snapshots enable row level security;
drop policy if exists "own rows" on public.widget_snapshots;
create policy "own rows" on public.widget_snapshots
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Read-only lookup by secret token for Scriptable / /api/widget (no auth cookie or expiring JWT needed).
create or replace function public.get_widget_snapshot(p_token uuid)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'payload', payload,
    'updated_at', updated_at
  )
  from public.widget_snapshots
  where token = p_token;
$$;

grant execute on function public.get_widget_snapshot(uuid) to anon, authenticated;
