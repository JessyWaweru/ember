import { useMemo } from 'react';

import { useDailyCalories, useProfile, useWorkouts } from './data';
import { addDays, todayKey } from './dates';
import { goalFor, rolledCarry } from './nutrition';

/**
 * Each day's calorie numbers, worked out the same way everywhere: the goal after what the day before carried in
 * (leftovers add, overshoot past the grace takes away). Burned calories are shown but never raise what you can eat.
 */
export function useBudget() {
  const base = useProfile().data?.calorie_goal ?? 0;
  // Same query the habits use, so it's shared from cache.
  const eaten = useDailyCalories(addDays(todayKey(), -400)).data;
  const workouts = useWorkouts().data;

  return useMemo(() => {
    const burnedBy = new Map<string, number>();
    for (const w of workouts ?? []) burnedBy.set(w.log_date, (burnedBy.get(w.log_date) ?? 0) + w.calories_burned);
    const carriedOn = (d: string) => (eaten ? rolledCarry(base, eaten, d) : 0);
    const goalOn = (d: string) => goalFor(base, carriedOn(d));
    const burnedOn = (d: string) => burnedBy.get(d) ?? 0;
    return {
      /** calories eaten per day (undefined while loading) */
      eaten,
      carriedOn,
      goalOn,
      burnedOn,
      /** what the day allows: just its goal. Exercise doesn't buy extra food. */
      budgetOn: goalOn,
    };
  }, [base, eaten, workouts]);
}
