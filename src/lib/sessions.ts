import type { Exercise, ExerciseKind, WorkoutLog } from './types';

/**
 * A session is everything of one type on one day: all strength and bodyweight exercises make one
 * "Strength training" session, all cardio one "Cardio session". Each exercise keeps its own log (and rank);
 * sessions only change how they're counted and shown.
 */
export type SessionType = 'strength' | 'cardio';
export type Session = { key: string; date: string; type: SessionType; logs: WorkoutLog[]; burned: number };

export const SESSION_NAME: Record<SessionType, string> = { strength: 'Strength training', cardio: 'Cardio session' };

export const sessionType = (kind: ExerciseKind | undefined): SessionType => (kind === 'cardio' ? 'cardio' : 'strength');

/** Group logs into sessions, keeping the order they come in (newest first from useWorkouts). */
export function groupSessions(workouts: WorkoutLog[], exercises: Exercise[]): Session[] {
  const kind = new Map(exercises.map((e) => [e.id, e.kind]));
  const byKey = new Map<string, Session>();
  for (const w of workouts) {
    const type = sessionType(kind.get(w.exercise_id));
    const key = `${w.log_date}|${type}`;
    let s = byKey.get(key);
    if (!s) byKey.set(key, (s = { key, date: w.log_date, type, logs: [], burned: 0 }));
    s.logs.push(w);
    s.burned += w.calories_burned;
  }
  return [...byKey.values()];
}

/** How many sessions in these logs (count only, no grouping kept). */
export function countSessions(workouts: WorkoutLog[], exercises: Exercise[]) {
  const kind = new Map(exercises.map((e) => [e.id, e.kind]));
  return new Set(workouts.map((w) => `${w.log_date}|${sessionType(kind.get(w.exercise_id))}`)).size;
}
