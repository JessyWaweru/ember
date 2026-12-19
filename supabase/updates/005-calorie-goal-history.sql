-- Ember update 005: dated calorie goal history so changing your goal never re-grades past days.
-- Run after 004, in Supabase → SQL Editor. Safe to run again.

create table if not exists public.calorie_goal_history (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users(id) on delete cascade,
  effective_from    date not null,          -- applies from this day until the next row
  calorie_goal      int not null check (calorie_goal > 0),
  day_calorie_goals int[] check (day_calorie_goals is null or (cardinality(day_calorie_goals) = 7 and 0 < all (day_calorie_goals))),
  created_at        timestamptz not null default now(),
  unique (user_id, effective_from)
);

alter table public.calorie_goal_history enable row level security;
drop policy if exists "own rows" on public.calorie_goal_history;
create policy "own rows" on public.calorie_goal_history
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Starting row from each profile's current goals. Dated far back so it covers every past day and an edit made
-- today never overwrites it.
insert into public.calorie_goal_history (user_id, effective_from, calorie_goal, day_calorie_goals)
select id, '2000-01-01', calorie_goal, day_calorie_goals from public.profiles
on conflict (user_id, effective_from) do nothing;
