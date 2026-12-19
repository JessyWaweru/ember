export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type ExerciseKind = 'strength' | 'bodyweight' | 'cardio';
export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type GoalType = 'lose' | 'maintain' | 'gain';

export type CalorieGoalSettings = {
  effective_from: string;
  calorie_goal: number;
  day_calorie_goals: (number | null)[] | null;
};

export type Profile = {
  id: string;
  display_name: string | null;
  sex: Sex | null;
  birth_year: number | null;
  height_cm: number | null;
  weight_kg: number | null;
  goal_weight_kg: number | null;
  activity_level: ActivityLevel | null;
  goal_type: GoalType | null;
  calorie_goal: number;
  /**
   * A goal per weekday, Sunday first (index = getDay()); null entries use calorie_goal. Missing entirely until
   * supabase/updates/003 has been run.
   */
  day_calorie_goals?: (number | null)[] | null;
  /** Sorted oldest first, attached on fetch, never sent to the profiles table; missing/empty = use calorie_goal/day_calorie_goals. */
  goal_history?: CalorieGoalSettings[];
  protein_goal: number;
  carbs_goal: number;
  fat_goal: number;
  onboarded: boolean;
};

export type Meal = {
  id: string;
  log_date: string;
  meal_type: MealType;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servings: number;
  created_at: string;
};
export type NewMeal = Omit<Meal, 'id' | 'created_at'>;

export type WeightLog = { id: string; log_date: string; weight_kg: number };

export type Exercise = { id: string; name: string; kind: ExerciseKind; created_at: string };

export type SetPart = { reps: number; variant?: string; knees?: boolean };
/** `variant` is a variation id (see variants.ts), `knees` its knee version; `then` holds reps done straight after. */
export type WorkoutSet = SetPart & { weight?: number; then?: SetPart[] };

export type WorkoutLog = {
  id: string;
  exercise_id: string;
  log_date: string;
  sets: WorkoutSet[];
  duration_min: number | null;
  distance_km: number | null;
  calories_burned: number;
  notes: string | null;
  created_at: string;
};
export type NewWorkoutLog = Omit<WorkoutLog, 'id' | 'created_at'>;

export type HabitSettings = {
  habit_id: string;
  effective_from: string;
  days: number[];
  target_count: number;
  kind: HabitKind;
  auto: HabitAuto | null;
};

export type Habit = {
  id: string;
  name: string;
  emoji: string;
  color: string;
  days: number[];
  target_count: number;
  kind: HabitKind;
  section: HabitSection;
  /** Ticks itself off from your food log or workouts; null = you check it off. */
  auto: HabitAuto | null;
  archived: boolean;
  sort_order: number;
  created_at: string;
  /** Sorted oldest first, attached on fetch; missing/empty = use the habit's own fields. */
  history?: HabitSettings[];
};
// `auto` is left out (undefined) when it doesn't change, so habits save even before update 001 adds the column.
export type NewHabit = Pick<Habit, 'name' | 'emoji' | 'color' | 'days' | 'target_count' | 'kind' | 'section'> & { auto?: HabitAuto | null };

export type HabitAuto = 'calorie_cap' | 'cardio' | 'strength' | 'food_log';

export type HabitKind = 'good' | 'bad';
export type HabitSection = 'morning' | 'afternoon' | 'evening' | 'anytime';
export type HabitLogStatus = 'done' | 'skipped' | 'failed';
/**
 * Derived, never stored: `pause` is set on days a pause covers (status 'skipped'); `recovered` on a calorie slip
 * that later days on budget made up for (status 'done').
 */
export type HabitLog = {
  id: string;
  habit_id: string;
  log_date: string;
  count: number;
  status: HabitLogStatus;
  pause?: HabitPause;
  recovered?: boolean;
};

/** A break from some (habit_id) or all (null) habits, from start_date to end_date inclusive (null = until resumed). */
export type HabitPause = { id: string; habit_id: string | null; start_date: string; end_date: string | null; reason: string; created_at: string };
export type NewHabitPause = Pick<HabitPause, 'habit_id' | 'start_date' | 'end_date' | 'reason'>;
