-- Ember update 003: a calorie goal for each day of the week. Run after 002, in Supabase → SQL Editor. Safe to run again.
-- Seven entries, Sunday first (the index is JavaScript's getDay()). A null entry, or a null column, means that day
-- uses calorie_goal. The existing "own profile" row-level security policy already covers the new column.
alter table public.profiles add column if not exists day_calorie_goals int[]
  check (day_calorie_goals is null or (cardinality(day_calorie_goals) = 7 and 0 < all (day_calorie_goals)));
