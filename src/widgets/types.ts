// Props each home-screen widget renders. The app computes them and pushes snapshots
// whenever your data changes (see sync.ts) — widgets can't query Supabase themselves.

export type WidgetMealItem = {
  name: string;
  calories: number;
  mealType: string;
};

export type CaloriesWidgetProps = {
  eaten: number;
  burned: number;
  goal: number;
  protein: number;
  carbs: number;
  fat: number;
  proteinGoal: number;
  carbsGoal: number;
  fatGoal: number;
  meals?: WidgetMealItem[];
};

export type WidgetTrainingItem = {
  name: string;
  detail: string;
  calories: number;
  kind: string;
};

export type ExerciseWidgetProps = {
  burnedToday: number;
  sessionsToday: number;
  sessionsThisWeek: number;
  rankTitle: string;
  rankColor: string;
  rankEmoji: string;
  /** e.g. "Bench Press · Gold 2/3" */
  topExercise: string;
  todayItems?: WidgetTrainingItem[];
};

export type HabitsWidgetProps = {
  done: number;
  total: number;
  /** 0–100 integer completion percentage (with part credit for counted habits), matching the Habits tab. */
  pct?: number;
  perfectStreak?: number;
  items: { emoji: string; name: string; done: boolean; color: string; streak: number }[];
};

export type Habit30DayCell = 'done' | 'partial' | 'open' | 'failed' | 'skipped' | 'off';

export type Habit30Row = {
  emoji: string;
  name: string;
  color: string;
  rate30: number;
  streak: number;
  /** 30 entries oldest → newest */
  days: Habit30DayCell[];
  /** Current calendar month (day 1 .. daysInMonth) */
  monthDays?: Habit30DayCell[];
};

export type Habits30WidgetProps = {
  /** Overall 30-day completion percentage (0–100). */
  rate30: number;
  perfect30: number;
  /** 30 entries oldest → newest: null = nothing scheduled/all paused, 0..1 = completion credit. */
  days: (number | null)[];
  /** Full current calendar month for the calendar-ring widget. */
  monthLabel?: string;
  firstWeekday?: number;
  daysInMonth?: number;
  todayDay?: number;
  monthRate?: number;
  monthPerfect?: number;
  /** Current calendar month (day 1 .. daysInMonth): null = future/off/paused, 0..1 = completion credit. */
  monthDays?: (number | null)[];
  habits: Habit30Row[];
};

export type WidgetDayBundle = {
  calories: CaloriesWidgetProps;
  exercise: ExerciseWidgetProps;
  habits: HabitsWidgetProps;
  habits30?: Habits30WidgetProps;
};

/** Stored in Supabase `widget_snapshots.payload` for Scriptable / external widgets. */
export type WidgetSnapshotPayload = {
  todayKey: string;
  dayEndsAt: string;
  today: WidgetDayBundle;
  tomorrow: WidgetDayBundle;
};
