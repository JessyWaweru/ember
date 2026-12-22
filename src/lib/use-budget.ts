import { useMemo } from 'react';

import { useDailyCalories, useHabitPauses, useHabits, useProfile, useWorkouts } from './data';
import { addDays, todayKey } from './dates';
import { calorieRestDays } from './habits';
import { baseGoalOn, goalFor, rolledCarry } from './nutrition';

/**
 * Each day's calorie numbers, worked out the same way everywhere: the goal after what the day before carried in
 * (leftovers add, overshoot past the grace takes away). Burned calories are shown but never raise what you can eat.
 * Each day starts from its weekday's goal (see baseGoalOn), so goals can differ between days of the week.
 */
export function useBudget() {
  const profile = useProfile().data;
  const calorieGoal = profile?.calorie_goal ?? 0;
  const dayGoals = profile?.day_calorie_goals;
  const goalHistory = profile?.goal_history;
  // Same query the habits use, so it's shared from cache.
  const eaten = useDailyCalories(addDays(todayKey(), -400)).data;
  const workouts = useWorkouts().data;
  const habits = useHabits().data;
  const pauses = useHabitPauses().data;

  return useMemo(() => {
    const burnedBy = new Map<string, number>();
    for (const w of workouts ?? []) burnedBy.set(w.log_date, (burnedBy.get(w.log_date) ?? 0) + w.calories_burned);
    const baseOn = (d: string) =>
      baseGoalOn({ calorie_goal: calorieGoal, day_calorie_goals: dayGoals, goal_history: goalHistory }, d);
    const rest = calorieRestDays(habits ?? [], pauses ?? []);
    const carriedOn = (d: string) => (eaten ? rolledCarry(baseOn, eaten, d, rest) : 0);
    const goalOn = (d: string) => goalFor(baseOn(d), carriedOn(d));
    const burnedOn = (d: string) => burnedBy.get(d) ?? 0;
    return {
      /** calories eaten per day (undefined while loading) */
      eaten,
      /** the day's own goal before carry-over: its weekday's goal, or the everyday one */
      baseOn,
      carriedOn,
      goalOn,
      burnedOn,
      /** what the day allows: just its goal. Exercise doesn't buy extra food. */
      budgetOn: goalOn,
    };
  }, [calorieGoal, dayGoals, goalHistory, eaten, workouts, habits, pauses]);
}
