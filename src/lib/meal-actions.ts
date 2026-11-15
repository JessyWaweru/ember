import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { toast } from '@/components/toast';

import { mealsApi } from './data';
import { sound } from './sound';
import type { Meal, NewMeal } from './types';

/** A logged entry as a fresh one for another day or meal. */
export const relog = (m: Meal, to: Pick<NewMeal, 'log_date' | 'meal_type'>): NewMeal => ({
  name: m.name, calories: m.calories, protein: m.protein, carbs: m.carbs, fat: m.fat, servings: m.servings,
  log_date: to.log_date, meal_type: to.meal_type,
});

/**
 * One-tap food actions. Both act straight away and confirm with a toast that can undo them,
 * so nothing asks "are you sure?" and nothing is lost to a stray tap.
 */
export function useMealActions() {
  const qc = useQueryClient();
  const [logging, setLogging] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['meals'] });
  const failed = (what: string) => (e: unknown) => toast(`Couldn't ${what}: ${(e as Error).message}`, { tone: 'error' });

  /** Logs the entries now. `label` is the toast text (defaults to "Logged <name>"). */
  async function log(meals: NewMeal[], label?: string) {
    if (meals.length === 0) return;
    setLogging(true);
    try {
      const rows = await mealsApi.insert(meals);
      await refresh();
      sound.success();
      toast(label ?? `Logged ${meals[0].name}`, {
        action: {
          label: 'Undo',
          onPress: () => (sound.undo(), mealsApi.remove(rows.map((r) => r.id)).then(refresh, failed('undo that'))),
        },
      });
    } catch (e) {
      failed('log that')(e);
    } finally {
      setLogging(false);
    }
  }

  /** Deletes the entry now; Undo puts it back where it was. */
  async function del(meal: Meal) {
    try {
      await mealsApi.remove([meal.id]);
      await refresh();
      sound.remove();
      toast(`Deleted ${meal.name}`, {
        action: {
          label: 'Undo',
          onPress: () =>
            (sound.undo(), mealsApi.insert([{ ...relog(meal, meal), created_at: meal.created_at }]).then(refresh, failed('put that back'))),
        },
      });
    } catch (e) {
      failed('delete that')(e);
    }
  }

  return { log, del, logging };
}
