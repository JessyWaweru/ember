import { useEffect, useMemo, useRef } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/lib/auth';
import { useDailyCalories, useExercises, useMeals, useProfile, useWorkouts } from '@/lib/data';
import { addDays, dayEndsAt, fromDateKey, todayKey } from '@/lib/dates';
import { calorieRestDays, dayStatus, habitStats, isScheduled, logsByDate, settingsOn } from '@/lib/habits';
import { baseGoalOn, goalFor, rolledCarry } from '@/lib/nutrition';
import { countSessions } from '@/lib/sessions';
import { supabase } from '@/lib/supabase';
import { overallRank, rankExercise } from '@/lib/tiers';
import { useHabitData } from '@/lib/use-habit-data';
import { useBodyweight } from '@/lib/use-ranks';

import CaloriesWidget from './CaloriesWidget';
import ExerciseWidget from './ExerciseWidget';
import HabitsWidget from './HabitsWidget';
import type { CaloriesWidgetProps, ExerciseWidgetProps, HabitsWidgetProps, WidgetSnapshotPayload } from './types';

type AnyWidget<P> = {
  updateSnapshot: (p: P) => void;
  updateTimeline: (entries: { date: Date; props: P }[]) => void;
};

/** Show `props` now and (on iOS) `atMidnight` once the day rolls over at your day-end time. */
function push<P extends object>(widget: AnyWidget<P>, props: P, atMidnight: P) {
  try {
    if (Platform.OS === 'ios') {
      const midnight = dayEndsAt();
      widget.updateTimeline([
        { date: new Date(), props },
        { date: midnight, props: atMidnight },
      ]);
    } else {
      widget.updateSnapshot(props);
    }
  } catch (e) {
    // No widget support in this build (e.g. Expo Go or web) — nothing to update.
    if (__DEV__) console.warn('Widget update skipped:', e);
  }
}

/** Keeps native and Scriptable home-screen widgets in sync with today's data. Mount once, inside the signed-in app. */
export function useWidgetSync() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const today = todayKey();
  const profile = useProfile().data;
  const bodyweight = useBodyweight();
  const meals = useMeals(today).data;
  const dailyEaten = useDailyCalories(addDays(today, -400)).data;
  const workouts = useWorkouts().data;
  const exercises = useExercises().data;
  // Same view of habits as the app: auto habits filled in, paused days skipped.
  const habitData = useHabitData();
  const habits = habitData.isPending ? undefined : habitData.habits;
  const habitLogs = habitData.isPending ? undefined : habitData.logs;

  const burnedToday = useMemo(
    () => (workouts ?? []).filter((w) => w.log_date === today).reduce((s, w) => s + w.calories_burned, 0),
    [workouts, today]
  );

  const caloriesSnap = useMemo(() => {
    if (!profile || !meals || !dailyEaten) return null;
    const sum = (k: 'calories' | 'protein' | 'carbs' | 'fat') => meals.reduce((s, m) => s + m[k], 0);
    // Today's leftovers (or overshoot) roll into tomorrow's goal, so tomorrow's starts from how today went.
    const eaten = new Map(dailyEaten).set(today, sum('calories'));
    const tomorrow = addDays(today, 1);
    const baseOn = (d: string) => baseGoalOn(profile, d);
    const rest = calorieRestDays(habitData.habits, habitData.pauses);
    // Each day starts from its weekday's goal, then carries over from the day before.
    const goalOn = (d: string) => goalFor(baseOn(d), rolledCarry(baseOn, eaten, d, rest));
    const base: CaloriesWidgetProps = {
      eaten: 0, burned: 0, goal: baseOn(today), protein: 0, carbs: 0, fat: 0,
      proteinGoal: profile.protein_goal, carbsGoal: profile.carbs_goal, fatGoal: profile.fat_goal,
    };
    return {
      today: {
        ...base,
        goal: goalOn(today),
        eaten: sum('calories'), burned: burnedToday, protein: sum('protein'), carbs: sum('carbs'), fat: sum('fat'),
      },
      tomorrow: { ...base, goal: goalOn(tomorrow) },
    };
  }, [profile, meals, dailyEaten, burnedToday, today, habitData.habits, habitData.pauses]);

  const exerciseSnap = useMemo(() => {
    if (!profile || !workouts || !exercises) return null;
    const ranked = exercises
      .map((ex) => ({ ex, logs: workouts.filter((w) => w.exercise_id === ex.id) }))
      .filter((r) => r.logs.length > 0)
      .map((r) => ({ ex: r.ex, rank: rankExercise(r.ex, r.logs, bodyweight) }));
    const overall = overallRank(ranked.map((r) => r.rank));
    const top = [...ranked].sort((a, b) => b.rank.score - a.rank.score)[0];
    const weekStart = addDays(today, -fromDateKey(today).getDay());

    const base: ExerciseWidgetProps = {
      burnedToday: 0,
      sessionsToday: 0,
      sessionsThisWeek: countSessions(workouts.filter((w) => w.log_date >= weekStart), exercises),
      rankTitle: overall.title,
      rankColor: overall.tier.color,
      rankEmoji: overall.tier.emoji,
      topExercise: top ? `${top.ex.name} · ${top.rank.title}` : '',
    };
    return {
      today: { ...base, burnedToday, sessionsToday: countSessions(workouts.filter((w) => w.log_date === today), exercises) },
      tomorrow: { ...base, sessionsThisWeek: fromDateKey(addDays(today, 1)).getDay() === 0 ? 0 : base.sessionsThisWeek },
    };
  }, [profile, workouts, exercises, burnedToday, today, bodyweight]);

  const habitsSnap = useMemo(() => {
    if (!habits || !habitLogs) return null;
    const build = (day: string): HabitsWidgetProps => {
      const items = habits
        .map((h) => {
          const logs = logsByDate(h.id, habitLogs);
          // Tomorrow (the midnight entry) has no logs yet: good habits start open, bad ones clean.
          const status =
            day === today ? dayStatus(h, logs.get(day), day) : !isScheduled(h, day) ? 'off' : settingsOn(h, day).kind === 'bad' ? 'done' : 'open';
          return { h, status, streak: habitStats(h, logs).current };
        })
        .filter((x) => x.status !== 'off' && x.status !== 'skipped')
        .map(({ h, status, streak }) => ({ emoji: h.emoji, name: h.name, color: h.color, done: status === 'done', streak }))
        .sort((a, b) => Number(a.done) - Number(b.done));
      return { done: items.filter((i) => i.done).length, total: items.length, items };
    };
    return { today: build(today), tomorrow: build(addDays(today, 1)) };
  }, [habits, habitLogs, today]);

  useEffect(() => {
    if (caloriesSnap) push(CaloriesWidget as AnyWidget<CaloriesWidgetProps>, caloriesSnap.today, caloriesSnap.tomorrow);
  }, [caloriesSnap]);

  useEffect(() => {
    if (exerciseSnap) push(ExerciseWidget as AnyWidget<ExerciseWidgetProps>, exerciseSnap.today, exerciseSnap.tomorrow);
  }, [exerciseSnap]);

  useEffect(() => {
    if (habitsSnap) push(HabitsWidget as AnyWidget<HabitsWidgetProps>, habitsSnap.today, habitsSnap.tomorrow);
  }, [habitsSnap]);

  // Sync the combined snapshot to Supabase so iPhone Scriptable widgets can read it via /api/widget.
  const lastJson = useRef('');
  useEffect(() => {
    if (!userId || !caloriesSnap || !exerciseSnap || !habitsSnap) return;
    const payload: WidgetSnapshotPayload = {
      todayKey: today,
      dayEndsAt: dayEndsAt().toISOString(),
      today: { calories: caloriesSnap.today, exercise: exerciseSnap.today, habits: habitsSnap.today },
      tomorrow: { calories: caloriesSnap.tomorrow, exercise: exerciseSnap.tomorrow, habits: habitsSnap.tomorrow },
    };
    const serialized = JSON.stringify(payload);
    if (serialized === lastJson.current) return;
    const timer = setTimeout(() => {
      lastJson.current = serialized;
      void supabase
        .from('widget_snapshots')
        .upsert({ user_id: userId, payload, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
        .then(({ error }) => {
          // Silently ignore before update 006 is run; allow retry next change.
          if (error) lastJson.current = '';
        });
    }, 800);
    return () => clearTimeout(timer);
  }, [userId, today, caloriesSnap, exerciseSnap, habitsSnap]);
}
