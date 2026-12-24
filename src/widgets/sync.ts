import { useEffect, useMemo, useRef } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/lib/auth';
import { useDailyCalories, useExercises, useMeals, useProfile, useWorkouts } from '@/lib/data';
import { addDays, dateRange, dayEndsAt, fromDateKey, toDateKey, todayKey } from '@/lib/dates';
import {
  calorieRestDays,
  dayCredit,
  dayProgress,
  dayStatus,
  habitStats,
  isScheduled,
  logsByDate,
  perfectDayStreak,
  settingsOn,
} from '@/lib/habits';
import { baseGoalOn, goalFor, rolledCarry } from '@/lib/nutrition';
import { countSessions } from '@/lib/sessions';
import { supabase } from '@/lib/supabase';
import { overallRank, rankExercise } from '@/lib/tiers';
import { useHabitData } from '@/lib/use-habit-data';
import { useBodyweight } from '@/lib/use-ranks';
import { describeWorkout } from '@/lib/workout-format';

import CaloriesWidget from './CaloriesWidget';
import ExerciseWidget from './ExerciseWidget';
import HabitsWidget from './HabitsWidget';
import type {
  CaloriesWidgetProps,
  ExerciseWidgetProps,
  Habit30DayCell,
  Habits30WidgetProps,
  HabitsWidgetProps,
  WidgetSnapshotPayload,
} from './types';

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
      meals: [],
    };
    const todayMeals = [...meals]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 10)
      .map((m) => ({ name: m.name, calories: Math.round(m.calories), mealType: m.meal_type }));
    return {
      today: {
        ...base,
        goal: goalOn(today),
        eaten: sum('calories'), burned: burnedToday, protein: sum('protein'), carbs: sum('carbs'), fat: sum('fat'),
        meals: todayMeals,
      },
      tomorrow: { ...base, goal: goalOn(tomorrow), meals: [] },
    };
  }, [profile, meals, dailyEaten, burnedToday, today, habitData.habits, habitData.pauses]);

  const exerciseSnap = useMemo(() => {
    if (!profile || !workouts || !exercises) return null;
    const exById = new Map(exercises.map((e) => [e.id, e]));
    const ranked = exercises
      .map((ex) => ({ ex, logs: workouts.filter((w) => w.exercise_id === ex.id) }))
      .filter((r) => r.logs.length > 0)
      .map((r) => ({ ex: r.ex, rank: rankExercise(r.ex, r.logs, bodyweight) }));
    const overall = overallRank(ranked.map((r) => r.rank));
    const top = [...ranked].sort((a, b) => b.rank.score - a.rank.score)[0];
    const weekStart = addDays(today, -fromDateKey(today).getDay());
    const todayWorkouts = workouts.filter((w) => w.log_date === today);
    const todayItems = todayWorkouts.slice(0, 8).map((w) => {
      const ex = exById.get(w.exercise_id);
      const kind = ex?.kind ?? 'strength';
      return {
        name: ex?.name ?? 'Workout',
        detail: describeWorkout(kind, w),
        calories: Math.round(w.calories_burned),
        kind,
      };
    });

    const base: ExerciseWidgetProps = {
      burnedToday: 0,
      sessionsToday: 0,
      sessionsThisWeek: countSessions(workouts.filter((w) => w.log_date >= weekStart), exercises),
      rankTitle: overall.title,
      rankColor: overall.tier.color,
      rankEmoji: overall.tier.emoji,
      topExercise: top ? `${top.ex.name} · ${top.rank.title}` : '',
      todayItems: [],
    };
    return {
      today: { ...base, burnedToday, sessionsToday: countSessions(todayWorkouts, exercises), todayItems },
      tomorrow: { ...base, sessionsThisWeek: fromDateKey(addDays(today, 1)).getDay() === 0 ? 0 : base.sessionsThisWeek, todayItems: [] },
    };
  }, [profile, workouts, exercises, burnedToday, today, bodyweight]);

  const habitsSnap = useMemo(() => {
    if (!habits || !habitLogs) return null;
    const maps = new Map(habits.map((h) => [h.id, logsByDate(h.id, habitLogs)]));
    const perfectStreak = perfectDayStreak(habits, habitLogs);

    const buildDay = (day: string): HabitsWidgetProps => {
      let creditSum = 0;
      const items = habits
        .map((h) => {
          const logs = maps.get(h.id)!;
          const log = logs.get(day);
          // Tomorrow (the midnight entry) has no logs yet: good habits start open, bad ones clean.
          const status =
            day === today ? dayStatus(h, log, day) : !isScheduled(h, day) ? 'off' : settingsOn(h, day).kind === 'bad' ? 'done' : 'open';
          const credit = day === today ? dayCredit(h, log, status, day) : status === 'done' ? 1 : 0;
          return { h, status, credit, streak: habitStats(h, logs).current };
        })
        .filter((x) => x.status !== 'off' && x.status !== 'skipped')
        .map(({ h, status, credit, streak }) => {
          creditSum += credit;
          return { emoji: h.emoji, name: h.name, color: h.color, done: status === 'done', streak };
        })
        .sort((a, b) => Number(a.done) - Number(b.done));
      const pct = items.length ? Math.round((creditSum / items.length) * 100) : 0;
      return { done: items.filter((i) => i.done).length, total: items.length, pct, perfectStreak, items };
    };

    const build30 = (endDay: string): Habits30WidgetProps => {
      const range = dateRange(addDays(endDay, -29), endDay);
      const endDate = fromDateKey(endDay);
      const year = endDate.getFullYear();
      const month = endDate.getMonth();
      const firstOfMonth = new Date(year, month, 1);
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const firstWeekday = firstOfMonth.getDay();
      const todayDay = endDate.getDate();
      const monthLabel = firstOfMonth.toLocaleDateString('en-US', { month: 'long' });
      const monthKeys = Array.from({ length: daysInMonth }, (_, i) => toDateKey(new Date(year, month, i + 1)));

      const evalOverall = (k: string): { credit: number; total: number; perfect: boolean } | null => {
        if (k > endDay) return null;
        if (k > today) {
          const scheduled = habits.filter((h) => isScheduled(h, k));
          if (scheduled.length === 0) return null;
          const badDone = scheduled.filter((h) => settingsOn(h, k).kind === 'bad').length;
          return { credit: badDone, total: scheduled.length, perfect: badDone === scheduled.length };
        }
        const p = dayProgress(habits, maps, k);
        if (p.total === 0) return null;
        return { credit: p.credit, total: p.total, perfect: p.done === p.total };
      };

      let creditSum = 0;
      let totalCounted = 0;
      let perfect30 = 0;
      const days: (number | null)[] = range.map((k) => {
        const res = evalOverall(k);
        if (!res) return null;
        totalCounted += res.total;
        creditSum += res.credit;
        if (res.perfect) perfect30++;
        return res.credit / res.total;
      });

      let mCredit = 0;
      let mTotal = 0;
      let monthPerfect = 0;
      const monthDays: (number | null)[] = monthKeys.map((k) => {
        const res = evalOverall(k);
        if (!res) return null;
        mTotal += res.total;
        mCredit += res.credit;
        if (res.perfect) monthPerfect++;
        return res.credit / res.total;
      });

      const habitRows = habits.map((h) => {
        const logs = maps.get(h.id)!;
        const stats = habitStats(h, logs);
        const evalCell = (k: string): Habit30DayCell => {
          if (k > endDay) return 'off';
          if (k > today) {
            if (!isScheduled(h, k)) return 'off';
            return settingsOn(h, k).kind === 'bad' ? 'done' : 'open';
          }
          const log = logs.get(k);
          const s = dayStatus(h, log, k);
          if (s === 'open' && dayCredit(h, log, s, k) > 0) return 'partial';
          return s;
        };
        return {
          emoji: h.emoji,
          name: h.name,
          color: h.color,
          rate30: Math.round(stats.rate30 * 100),
          streak: stats.current,
          days: range.map(evalCell),
          monthDays: monthKeys.map(evalCell),
        };
      });

      return {
        rate30: totalCounted ? Math.round((creditSum / totalCounted) * 100) : 0,
        perfect30,
        days,
        monthLabel,
        firstWeekday,
        daysInMonth,
        todayDay,
        monthRate: mTotal ? Math.round((mCredit / mTotal) * 100) : 0,
        monthPerfect,
        monthDays,
        habits: habitRows,
      };
    };

    const tomorrow = addDays(today, 1);
    return {
      today: buildDay(today),
      tomorrow: buildDay(tomorrow),
      today30: build30(today),
      tomorrow30: build30(tomorrow),
    };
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
      today: {
        calories: caloriesSnap.today,
        exercise: exerciseSnap.today,
        habits: habitsSnap.today,
        habits30: habitsSnap.today30,
      },
      tomorrow: {
        calories: caloriesSnap.tomorrow,
        exercise: exerciseSnap.tomorrow,
        habits: habitsSnap.tomorrow,
        habits30: habitsSnap.tomorrow30,
      },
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
