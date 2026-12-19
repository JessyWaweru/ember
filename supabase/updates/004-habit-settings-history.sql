-- Ember update 004: dated history of habit grading settings so editing a habit never re-grades past days.
-- Run after 003, in Supabase → SQL Editor. Safe to run again.

create table if not exists public.habit_settings (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  habit_id       uuid not null references public.habits(id) on delete cascade,
  effective_from date not null,           -- applies from this day until the next row
  days           int[] not null,
  target_count   int not null check (target_count >= 1),
  kind           text not null check (kind in ('good', 'bad')),
  auto           text check (auto in ('calorie_cap', 'cardio', 'strength', 'food_log')),
  created_at     timestamptz not null default now(),
  unique (habit_id, effective_from)
);

alter table public.habit_settings enable row level security;
drop policy if exists "own rows" on public.habit_settings;
create policy "own rows" on public.habit_settings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Starting row for every existing habit, taken from its current settings.
insert into public.habit_settings (user_id, habit_id, effective_from, days, target_count, kind, auto)
select user_id, id, created_at::date, days, target_count, kind, auto from public.habits
on conflict (habit_id, effective_from) do nothing;
