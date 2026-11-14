import { useMemo } from 'react';

import { useExercises, useProfile, useWeights, useWorkouts } from './data';
import { rankExercise, weightOnFrom, type Bodyweight, type Rank } from './tiers';
import type { Exercise, WorkoutLog } from './types';

export type RankedExercise = { exercise: Exercise; logs: WorkoutLog[]; rank: Rank };

/** Your current bodyweight plus your weight on any past day, so each set is ranked at the weight you were then. */
export function useBodyweight(): Bodyweight {
  const current = useProfile().data?.weight_kg ?? null;
  const weights = useWeights().data;
  return useMemo(() => ({ current, on: weightOnFrom(weights ?? []) }), [current, weights]);
}

/** Every exercise with its logs and current rank (unlogged exercises get a Rookie rank). */
export function useRankedExercises() {
  const bodyweight = useBodyweight();
  const exercises = useExercises();
  const workouts = useWorkouts();

  const ranked = useMemo<RankedExercise[]>(() => {
    if (!exercises.data || !workouts.data) return [];
    return exercises.data.map((exercise) => {
      const logs = workouts.data.filter((w) => w.exercise_id === exercise.id);
      return { exercise, logs, rank: rankExercise(exercise, logs, bodyweight) };
    });
  }, [exercises.data, workouts.data, bodyweight]);

  return { ranked, isPending: exercises.isPending || workouts.isPending, workouts: workouts.data ?? [] };
}
