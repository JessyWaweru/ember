import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from './auth';
import { addDays, todayKey } from './dates';
import { createdKey } from './habits';
import { supabase } from './supabase';
import type {
  CalorieGoalSettings,
  Exercise,
  ExerciseKind,
  Habit,
  HabitLog,
  HabitLogStatus,
  HabitPause,
  HabitSettings,
  Meal,
  MealType,
  NewHabit,
  NewHabitPause,
  NewMeal,
  NewWorkoutLog,
  Profile,
  WeightLog,
  WorkoutLog,
} from './types';

async function unwrap<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

const useUid = () => {
  // Every hook below is only used inside the signed-in part of the app.
  const { session } = useAuth();
  return session!.user.id;
};

// ───────────── profile ─────────────

export function useProfile() {
  const id = useUid();
  return useQuery({
    queryKey: ['profile', id],
    queryFn: async () => {
      const [profile, historyRes] = await Promise.all([
        unwrap<Profile>(supabase.from('profiles').select('*').eq('id', id).single()),
        supabase
          .from('calorie_goal_history')
          .select('effective_from, calorie_goal, day_calorie_goals')
          .order('effective_from'),
      ]);
      const rows: CalorieGoalSettings[] =
        historyRes.error || !historyRes.data ? [] : (historyRes.data as CalorieGoalSettings[]);
      return { ...profile, goal_history: rows };
    },
  });
}

export function useUpdateProfile() {
  const id = useUid();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Profile>) => {
      const clean = { ...patch };
      delete clean.goal_history;
      const prev = qc.getQueryData<Profile>(['profile', id]);
      const updated = await unwrap<Profile>(
        supabase.from('profiles').update(clean).eq('id', id).select().single()
      );
      if (prev) {
        const calorie_goal = patch.calorie_goal ?? prev.calorie_goal;
        const day_calorie_goals =
          'day_calorie_goals' in patch ? (patch.day_calorie_goals ?? null) : (prev.day_calorie_goals ?? null);
        const changed =
          calorie_goal !== prev.calorie_goal ||
          JSON.stringify(day_calorie_goals) !== JSON.stringify(prev.day_calorie_goals ?? null);
        if (changed) {
          if (prev.onboarded && !prev.goal_history?.length) {
            await supabase.from('calorie_goal_history').upsert(
              {
                effective_from: '2000-01-01',
                calorie_goal: prev.calorie_goal,
                day_calorie_goals: prev.day_calorie_goals ?? null,
              },
              { onConflict: 'user_id,effective_from' }
            );
          }
          await supabase.from('calorie_goal_history').upsert(
            {
              effective_from: todayKey(),
              calorie_goal,
              day_calorie_goals,
            },
            { onConflict: 'user_id,effective_from' }
          );
        }
      }
      return updated;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  });
}

// ───────────── meals ─────────────

export function useMeals(date: string) {
  return useQuery({
    queryKey: ['meals', date],
    queryFn: () =>
      unwrap<Meal[]>(supabase.from('meals').select('*').eq('log_date', date).order('created_at')),
  });
}

/** Meals between two dates (inclusive), for history and charts. */
export function useMealsRange(start: string, end: string) {
  return useQuery({
    queryKey: ['meals', 'range', start, end],
    queryFn: () =>
      unwrap<Meal[]>(
        supabase.from('meals').select('*').gte('log_date', start).lte('log_date', end).order('created_at')
      ),
  });
}

/** A food you've logged before: its latest entry, how often you've had it, and the meal you usually have it at. */
export type KnownFood = { meal: Meal; times: number; usual: MealType };

/**
 * Distinct foods from your last 300 entries, most recent first, for one-tap re-logging.
 * `times` and `usual` let the app suggest your regulars for the meal you're about to log.
 */
export function useRecentFoods() {
  return useQuery({
    queryKey: ['meals', 'recent'],
    queryFn: async () => {
      const rows = await unwrap<Meal[]>(
        supabase.from('meals').select('*').order('created_at', { ascending: false }).limit(300)
      );
      const byName = new Map<string, { meal: Meal; times: number; types: Map<MealType, number> }>();
      for (const m of rows) {
        const key = m.name.trim().toLowerCase();
        const hit = byName.get(key) ?? { meal: m, times: 0, types: new Map<MealType, number>() };
        hit.times++;
        hit.types.set(m.meal_type, (hit.types.get(m.meal_type) ?? 0) + 1);
        byName.set(key, hit);
      }
      return [...byName.values()].slice(0, 60).map(
        ({ meal, times, types }): KnownFood => ({ meal, times, usual: [...types].sort((a, b) => b[1] - a[1])[0][0] })
      );
    },
  });
}

export function useSaveMeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...meal }: NewMeal & { id?: string }) =>
      id
        ? unwrap<Meal>(supabase.from('meals').update(meal).eq('id', id).select().single())
        : unwrap<Meal>(supabase.from('meals').insert(meal).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['meals'] }),
  });
}

/**
 * Plain (hook-free) writes for one-tap actions and their Undo. An Undo can be tapped after the row or sheet that
 * offered it has gone, so these must not depend on a mounted component.
 */
export const mealsApi = {
  /** `created_at` is only passed when putting a deleted entry back, so it keeps its place in the day. */
  insert: (meals: (NewMeal & { created_at?: string })[]) => unwrap<Meal[]>(supabase.from('meals').insert(meals).select()),
  remove: (ids: string[]) => unwrap(supabase.from('meals').delete().in('id', ids)),
};

// ───────────── weight ─────────────

export function useWeights() {
  return useQuery({
    queryKey: ['weights'],
    queryFn: () => unwrap<WeightLog[]>(supabase.from('weight_logs').select('*').order('log_date')),
  });
}

/** Your profile's current weight is always your most recent weigh-in — it drives strength ranks and burn estimates. */
async function syncProfileWeight(id: string) {
  const latest = await unwrap<Pick<WeightLog, 'weight_kg'>[]>(
    supabase.from('weight_logs').select('weight_kg').order('log_date', { ascending: false }).limit(1)
  );
  if (latest[0]) await unwrap(supabase.from('profiles').update({ weight_kg: latest[0].weight_kg }).eq('id', id));
}

/** Logs a weigh-in for a day (today unless `date` is given). One per day: logging again replaces it. */
export function useLogWeight() {
  const id = useUid();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: number | { weight_kg: number; date: string }) => {
      const { weight_kg, date } = typeof input === 'number' ? { weight_kg: input, date: todayKey() } : input;
      await unwrap(
        supabase.from('weight_logs').upsert({ log_date: date, weight_kg }, { onConflict: 'user_id,log_date' })
      );
      await syncProfileWeight(id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['weights'] });
      qc.invalidateQueries({ queryKey: ['profile'] });
    },
  });
}

export function useDeleteWeight() {
  const id = useUid();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (logId: string) => {
      await unwrap(supabase.from('weight_logs').delete().eq('id', logId));
      await syncProfileWeight(id);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['weights'] });
      qc.invalidateQueries({ queryKey: ['profile'] });
    },
  });
}

// ───────────── exercise ─────────────

export function useExercises() {
  return useQuery({
    queryKey: ['exercises'],
    queryFn: () => unwrap<Exercise[]>(supabase.from('exercises').select('*').order('name')),
  });
}

export function useCreateExercise() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ex: { name: string; kind: ExerciseKind }) =>
      unwrap<Exercise>(
        supabase.from('exercises').upsert(ex, { onConflict: 'user_id,name' }).select().single()
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['exercises'] }),
  });
}

/** Every workout you've logged. Ranks need the full history; it stays small for one person. */
export function useWorkouts() {
  return useQuery({
    queryKey: ['workouts'],
    queryFn: () =>
      unwrap<WorkoutLog[]>(
        supabase.from('workout_logs').select('*').order('log_date', { ascending: false }).order('created_at', { ascending: false })
      ),
  });
}

export function useSaveWorkout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...log }: NewWorkoutLog & { id?: string }) =>
      id
        ? unwrap(supabase.from('workout_logs').update(log).eq('id', id))
        : unwrap(supabase.from('workout_logs').insert(log)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workouts'] }),
  });
}

export function useDeleteWorkout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(supabase.from('workout_logs').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workouts'] }),
  });
}

// ───────────── habits ─────────────

async function fetchHabitsWithHistory(
  query: PromiseLike<{ data: Habit[] | null; error: { message: string } | null }>
): Promise<Habit[]> {
  const [habits, settingsRes] = await Promise.all([
    unwrap<Habit[]>(query),
    supabase
      .from('habit_settings')
      .select('habit_id, effective_from, days, target_count, kind, auto')
      .order('effective_from'),
  ]);
  const rows: HabitSettings[] = settingsRes.error || !settingsRes.data ? [] : (settingsRes.data as HabitSettings[]);
  const byHabit = new Map<string, HabitSettings[]>();
  for (const r of rows) {
    const list = byHabit.get(r.habit_id);
    if (list) list.push(r);
    else byHabit.set(r.habit_id, [r]);
  }
  return habits.map((h) => ({ ...h, history: byHabit.get(h.id) ?? [] }));
}

export function useHabits() {
  return useQuery({
    queryKey: ['habits'],
    queryFn: () =>
      fetchHabitsWithHistory(
        supabase.from('habits').select('*').eq('archived', false).order('sort_order').order('created_at')
      ),
  });
}

/** Active and archived habits, for the manage screen. */
export function useAllHabits() {
  return useQuery({
    queryKey: ['habits', 'all'],
    queryFn: () => fetchHabitsWithHistory(supabase.from('habits').select('*').order('sort_order').order('created_at')),
  });
}

export function useRestoreHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(supabase.from('habits').update({ archived: false }).eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['habits'] }),
  });
}

/** Deletes a habit and its whole history. */
export function useDeleteHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(supabase.from('habits').delete().eq('id', id)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['habits'] });
      qc.invalidateQueries({ queryKey: ['habit_logs'] });
      qc.invalidateQueries({ queryKey: ['habit_pauses'] });
    },
  });
}

export function useHabitPauses() {
  return useQuery({
    queryKey: ['habit_pauses'],
    queryFn: () => unwrap<HabitPause[]>(supabase.from('habit_pauses').select('*').order('start_date', { ascending: false })),
  });
}

export function useAddPauses() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (pauses: NewHabitPause[]) => unwrap(supabase.from('habit_pauses').insert(pauses)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['habit_pauses'] }),
  });
}

/** Resume: a pause that hasn't started is removed; a running one ends yesterday, so today counts again. */
export function useEndPause() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (pause: HabitPause) => {
      const today = todayKey();
      return pause.start_date >= today
        ? unwrap(supabase.from('habit_pauses').delete().eq('id', pause.id))
        : unwrap(supabase.from('habit_pauses').update({ end_date: addDays(today, -1) }).eq('id', pause.id));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['habit_pauses'] }),
  });
}

/** Delete a pause outright (e.g. removing a backdated past pause). */
export function useDeletePause() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(supabase.from('habit_pauses').delete().eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['habit_pauses'] }),
  });
}

/** Calories eaten per day since `start`, paged past Supabase's 1000-row limit. Feeds the calorie-cap habit. */
export function useDailyCalories(start: string) {
  return useQuery({
    queryKey: ['meals', 'daily', start],
    queryFn: async () => {
      const totals = new Map<string, number>();
      for (let from = 0; ; from += 1000) {
        const rows = await unwrap<Pick<Meal, 'log_date' | 'calories'>[]>(
          supabase.from('meals').select('log_date, calories').gte('log_date', start).order('log_date').range(from, from + 999)
        );
        for (const r of rows) totals.set(r.log_date, (totals.get(r.log_date) ?? 0) + r.calories);
        if (rows.length < 1000) return totals;
      }
    },
  });
}

/** One year of habit check-ins — enough for the heatmaps and streaks. */
export function useHabitLogs() {
  return useQuery({
    queryKey: ['habit_logs'],
    queryFn: () =>
      unwrap<HabitLog[]>(supabase.from('habit_logs').select('*').gte('log_date', addDays(todayKey(), -400))),
  });
}

const sameDays = (a: number[], b: number[]) => {
  if (a.length !== b.length) return false;
  const sa = [...a].sort((x, y) => x - y);
  const sb = [...b].sort((x, y) => x - y);
  return sa.every((v, i) => v === sb[i]);
};

export function useSaveHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, existing, ...habit }: NewHabit & { id?: string; existing?: Habit }) => {
      if (!id) {
        const created = await unwrap<Habit>(supabase.from('habits').insert(habit).select().single());
        await supabase.from('habit_settings').upsert(
          {
            habit_id: created.id,
            effective_from: todayKey(),
            days: created.days,
            target_count: created.target_count,
            kind: created.kind,
            auto: created.auto ?? null,
          },
          { onConflict: 'habit_id,effective_from' }
        );
        return created;
      }

      const updated = await unwrap(supabase.from('habits').update(habit).eq('id', id));
      if (existing) {
        const nextAuto = habit.auto === undefined ? existing.auto : habit.auto;
        const changed =
          !sameDays(habit.days, existing.days) ||
          habit.target_count !== existing.target_count ||
          habit.kind !== existing.kind ||
          (nextAuto ?? null) !== (existing.auto ?? null);
        if (changed) {
          if (!existing.history?.length) {
            await supabase.from('habit_settings').upsert(
              {
                habit_id: id,
                effective_from: createdKey(existing),
                days: existing.days,
                target_count: existing.target_count,
                kind: existing.kind,
                auto: existing.auto ?? null,
              },
              { onConflict: 'habit_id,effective_from' }
            );
          }
          await supabase.from('habit_settings').upsert(
            {
              habit_id: id,
              effective_from: todayKey(),
              days: habit.days,
              target_count: habit.target_count,
              kind: habit.kind,
              auto: nextAuto ?? null,
            },
            { onConflict: 'habit_id,effective_from' }
          );
        }
      }
      return updated;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['habits'] }),
  });
}

export function useArchiveHabit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(supabase.from('habits').update({ archived: true }).eq('id', id)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['habits'] }),
  });
}

type HabitLogInput = { habit_id: string; log_date: string } & (
  | { clear: true }
  | { clear?: false; count: number; status: HabitLogStatus }
);

/** Sets (or clears) a habit's log for one day. Optimistic so check-offs feel instant. */
export function useSetHabitLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: HabitLogInput) => {
      const { habit_id, log_date } = input;
      if (input.clear) {
        await unwrap(supabase.from('habit_logs').delete().eq('habit_id', habit_id).eq('log_date', log_date));
      } else {
        await unwrap(
          supabase
            .from('habit_logs')
            .upsert({ habit_id, log_date, count: input.count, status: input.status }, { onConflict: 'habit_id,log_date' })
        );
      }
    },
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: ['habit_logs'] });
      const prev = qc.getQueryData<HabitLog[]>(['habit_logs']);
      qc.setQueryData<HabitLog[]>(['habit_logs'], (old = []) => {
        const rest = old.filter((l) => !(l.habit_id === input.habit_id && l.log_date === input.log_date));
        if (input.clear) return rest;
        const { habit_id, log_date, count, status } = input;
        return [...rest, { id: `tmp-${habit_id}-${log_date}`, habit_id, log_date, count, status }];
      });
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(['habit_logs'], ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: ['habit_logs'] }),
  });
}

// ───────────── widget snapshots (Scriptable) ─────────────

export type WidgetSnapshotMeta = { token: string; updated_at: string };

function randomUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Fetches (or creates) the user's private Scriptable widget token. */
export function useWidgetSnapshot() {
  return useQuery({
    queryKey: ['widget_snapshot'],
    retry: false,
    queryFn: async () => {
      const existing = await unwrap<WidgetSnapshotMeta | null>(
        supabase.from('widget_snapshots').select('token, updated_at').maybeSingle()
      );
      if (existing) return existing;
      return unwrap<WidgetSnapshotMeta>(
        supabase.from('widget_snapshots').insert({}).select('token, updated_at').single()
      );
    },
  });
}

/** Rotates the private widget token, immediately invalidating any previously shared URL. */
export function useRotateWidgetToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData.session?.user.id;
      if (!userId) throw new Error('Not signed in');
      const token = randomUuid();
      return unwrap<WidgetSnapshotMeta>(
        supabase.from('widget_snapshots').update({ token }).eq('user_id', userId).select('token, updated_at').single()
      );
    },
    onSuccess: (data) => qc.setQueryData(['widget_snapshot'], data),
  });
}
