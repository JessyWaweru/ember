import type { Exercise, WorkoutLog, WorkoutSet } from './types';
import { partFactor, partLabel, setParts, standardReps, variantsFor } from './variants';

// Liftoff-style ranks: every exercise is ranked on its own, based on your best
// performance. Each tier (except the last) is split into three divisions, 1/3 → 2/3 → 3/3 (3/3 is the top).

export const TIERS = [
  { name: 'Rookie', color: '#8B8B93', emoji: '🪵' },
  { name: 'Bronze', color: '#CD7F32', emoji: '🥉' },
  { name: 'Silver', color: '#C0C7D1', emoji: '🥈' },
  { name: 'Gold', color: '#F5C542', emoji: '🥇' },
  { name: 'Platinum', color: '#5EEAD4', emoji: '💠' },
  { name: 'Diamond', color: '#60A5FA', emoji: '💎' },
  { name: 'Master', color: '#C084FC', emoji: '👑' },
  { name: 'Legend', color: '#FF6B2C', emoji: '🔥' },
] as const;

// Shown as a fraction so it's obvious which way is up.
const divisionLabel = (level: number) => `${level}/3`;

// Thresholds where Bronze, Silver, … Legend start (Rookie starts at 0).
// The ladder follows common strength standards: Bronze ≈ beginner, Silver ≈ novice, Gold ≈ intermediate
// (a few years of real training — already impressive), Platinum ≈ advanced, Diamond ≈ elite gym lifter,
// Master ≈ competitive athlete, Legend ≈ national/world-class. Each step gets harder than the last.
// First match wins, so specific patterns come before general ones.
type Rule = { match: RegExp; thresholds: number[] };

// Strength: best estimated 1-rep max ÷ bodyweight.
const STRENGTH: Rule[] = [
  { match: /romanian|rdl|stiff/i, thresholds: [0.75, 1.1, 1.5, 1.9, 2.2, 2.5, 2.8] },
  { match: /deadlift/i, thresholds: [1.0, 1.5, 2.0, 2.5, 2.9, 3.3, 3.7] },
  // external load only (bodyweight not included)
  { match: /split squat|lunge/i, thresholds: [0.25, 0.45, 0.65, 0.9, 1.1, 1.3, 1.5] },
  { match: /leg press/i, thresholds: [1.0, 1.75, 2.5, 3.25, 4.0, 4.75, 5.5] },
  { match: /squat/i, thresholds: [0.75, 1.1, 1.5, 1.9, 2.3, 2.7, 3.1] },
  { match: /bench|chest press/i, thresholds: [0.5, 0.75, 1.0, 1.35, 1.65, 1.95, 2.3] },
  { match: /overhead|ohp|shoulder press|military/i, thresholds: [0.35, 0.55, 0.75, 0.95, 1.15, 1.35, 1.55] },
  { match: /row/i, thresholds: [0.5, 0.75, 1.0, 1.3, 1.6, 1.85, 2.1] },
  { match: /pulldown/i, thresholds: [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0] },
  { match: /curl|tricep|extension/i, thresholds: [0.2, 0.35, 0.5, 0.7, 0.85, 1.0, 1.15] },
  { match: /raise|fly/i, thresholds: [0.08, 0.14, 0.2, 0.28, 0.36, 0.44, 0.52] },
  { match: /.*/, thresholds: [0.35, 0.55, 0.8, 1.05, 1.3, 1.55, 1.8] },
];

// Bodyweight: most strict reps in a single set, as done by a 75 kg athlete (see bodyweightScale).
const BODYWEIGHT: Rule[] = [
  { match: /pull.?up|chin.?up/i, thresholds: [1, 5, 10, 15, 20, 26, 32] },
  { match: /push.?up/i, thresholds: [10, 20, 35, 50, 65, 80, 100] },
  // reps per leg in one set
  { match: /split squat|lunge/i, thresholds: [8, 15, 25, 35, 45, 60, 75] },
  { match: /dip/i, thresholds: [3, 8, 15, 22, 30, 38, 48] },
  { match: /.*/, thresholds: [10, 20, 35, 50, 65, 80, 100] },
];

// Cardio: distance sports rank on best distance in one session.
const DISTANCE: Rule[] = [
  { match: /walk.*jog|jog.*walk/i, thresholds: [2, 4, 7, 10, 15, 21.1, 30] },
  { match: /walk|hike/i, thresholds: [2, 4, 8, 12, 20, 30, 42.2] },
  { match: /run|jog/i, thresholds: [2, 5, 10, 15, 21.1, 30, 42.2] },
  { match: /cycl|bike/i, thresholds: [5, 15, 30, 50, 80, 120, 160] },
  { match: /swim/i, thresholds: [0.25, 0.5, 1, 2, 3, 5, 10] },
];
// Everything else ranks on its longest session, in minutes.
const DURATION: Rule[] = [
  { match: /box|kick|shadow|hiit|muay|martial/i, thresholds: [10, 20, 30, 45, 60, 90, 120] },
  { match: /.*/, thresholds: [15, 30, 45, 60, 90, 120, 180] },
];

export const epley1RM = (weight: number, reps: number) => (reps <= 1 ? weight : weight * (1 + reps / 30));

/** Your bodyweight now, and on any given day (from your weight log). */
export type Bodyweight = { current: number | null; on?: (date: string) => number | null };

/** Weight on a date: the last weigh-in on or before it, else the first one after. Null with no weigh-ins. */
export function weightOnFrom(weights: { log_date: string; weight_kg: number }[]): (date: string) => number | null {
  const sorted = [...weights].sort((a, b) => a.log_date.localeCompare(b.log_date));
  return (date) => {
    if (!sorted.length) return null;
    let found = sorted[0].weight_kg;
    for (const w of sorted) {
      if (w.log_date > date) break;
      found = w.weight_kg;
    }
    return found;
  };
}

const REF_KG = 75;

// Bodyweight reps are ranked as what a 75 kg athlete of the same relative strength would manage.
// A push-up lifts a fixed share of your bodyweight, so a set implies a 1-rep max (Epley); that strength is
// scaled to 75 kg by bodyweight^(2/3) (the allometric scaling behind formulas like Wilks), then turned
// back into reps at a 75 kg body's load. The load share cancels out, leaving:
//   reps at 75 kg = 30 × ((bw / 75)^(1/3) × (1 + reps / 30) − 1)
// e.g. 10 push-ups at 130 kg ≈ 18 at 75 kg. Epley drifts past ~20 reps, so reps beyond that count at the
// curve's slope there instead.
const EPLEY_CAP = 20;

/** A set of `reps` (standard reps) at `bw` kg, as reps for a 75 kg athlete. */
function repsAt75(reps: number, bw: number) {
  const k = (bw / REF_KG) ** (1 / 3);
  const r = Math.min(reps, EPLEY_CAP);
  const v = 30 * (k * (1 + r / 30) - 1) + Math.max(0, reps - EPLEY_CAP) * k;
  // Rounded so 10 reps at 75 kg is exactly 10, not 9.999… (which would miss a threshold).
  return Math.max(0, Math.round(v * 1e6) / 1e6);
}

/** Inverse of repsAt75: the reps at `bw` kg that score `v`. */
function repsFrom75(v: number, bw: number) {
  const k = (bw / REF_KG) ** (1 / 3);
  const atCap = 30 * (k * (1 + EPLEY_CAP / 30) - 1);
  if (v > atCap) return EPLEY_CAP + (v - atCap) / k;
  return Math.max(0, 30 * ((v / 30 + 1) / k - 1));
}

type Metric = {
  value: number;
  thresholds: number[];
  /** The best performance, as you'd read it (e.g. "9 reps"). */
  current: string;
  /** What reaching score `v` takes for you today (e.g. "10 reps"). */
  target: (v: number) => string;
  label: string;
  /** How the shown number was worked out, when it isn't simply what was logged. */
  note?: string;
};

const num = (n: number) => String(+n.toFixed(2));

/** e.g. "6 + 5 knee × 0.5 = 8.5, rounded to 9", or undefined when every rep counted as one. */
function standardRepsNote(s: WorkoutSet, shown: number): string | undefined {
  const parts = setParts(s);
  if (parts.every((p) => partFactor(p) === 1)) return undefined;
  const sum = parts
    .map((p) => {
      const label = partLabel(p);
      const reps = label === 'standard' ? String(p.reps) : `${p.reps} ${label}`;
      return partFactor(p) === 1 ? reps : `${reps} × ${num(partFactor(p))}`;
    })
    .join(' + ');
  const total = standardReps(s);
  const rounded = shown !== +total.toFixed(2) ? `, rounded to ${shown}` : '';
  return `From ${sum} = ${num(total)}${rounded}. Variations count by how hard they are vs a standard rep.`;
}

/** The highest-scoring set across logs, scored at the bodyweight on the day it was done. */
function bestSet(logs: WorkoutLog[], bwOn: (date: string) => number, score: (s: WorkoutSet, bw: number) => number) {
  let best: { set: WorkoutSet; value: number } | undefined;
  for (const l of logs) {
    const bw = bwOn(l.log_date);
    for (const set of l.sets) {
      const value = score(set, bw);
      if (!best || value > best.value) best = { set, value };
    }
  }
  return best;
}

function metricFor(exercise: Exercise, logs: WorkoutLog[], bodyweight: Bodyweight): Metric {
  const now = bodyweight.current || REF_KG;
  const bwOn = (date: string) => bodyweight.on?.(date) || now;
  if (exercise.kind === 'strength') {
    const best = bestSet(logs, bwOn, (s, bw) => epley1RM(s.weight ?? 0, s.reps) / bw);
    return {
      value: best?.value ?? 0,
      thresholds: STRENGTH.find((r) => r.match.test(exercise.name))!.thresholds,
      current: `${best ? epley1RM(best.set.weight ?? 0, best.set.reps).toFixed(0) : 0} kg`,
      target: (v) => `${Math.ceil(v * now - 1e-9)} kg`,
      label: 'Est. 1RM',
    };
  }
  if (exercise.kind === 'bodyweight') {
    // Variations count by difficulty (a knee rep is half a standard one), so mixed sets rank fairly.
    const best = bestSet(logs, bwOn, (s, bw) => repsAt75(standardReps(s), bw));
    const reps = best ? standardReps(best.set) : 0;
    return {
      note: best && variantsFor(exercise) ? standardRepsNote(best.set, Math.round(reps)) : undefined,
      value: best?.value ?? 0,
      thresholds: BODYWEIGHT.find((r) => r.match.test(exercise.name))!.thresholds,
      current: `${Math.round(reps)} reps`,
      // In your own reps at today's bodyweight, rounded up so the number actually gets you there.
      target: (v) => `${Math.ceil(repsFrom75(v, now) - 1e-9)} reps`,
      label: variantsFor(exercise) ? 'Best set (in standard reps)' : 'Best set',
    };
  }
  const distanceRule = DISTANCE.find((r) => r.match.test(exercise.name));
  if (distanceRule) {
    const value = Math.max(0, ...logs.map((l) => l.distance_km ?? 0));
    return {
      value,
      thresholds: distanceRule.thresholds,
      current: `${value.toFixed(1)} km`,
      target: (v) => `${v.toFixed(1)} km`,
      label: 'Longest distance',
    };
  }
  const value = Math.max(0, ...logs.map((l) => l.duration_min ?? 0));
  return {
    value,
    thresholds: DURATION.find((r) => r.match.test(exercise.name))!.thresholds,
    current: `${Math.round(value)} min`,
    target: (v) => `${Math.ceil(v - 1e-9)} min`,
    label: 'Longest session',
  };
}

export type Rank = {
  tierIndex: number;
  tier: (typeof TIERS)[number];
  /** 1–3, higher is better; null at the top tier */
  division: number | null;
  /** e.g. "Gold 2/3" */
  title: string;
  /** 0–1 progress toward the next division (or 1 at the top) */
  progress: number;
  /** Continuous score: tierIndex + fraction, handy for averaging and rank-up checks */
  score: number;
  /** The raw (bodyweight-adjusted) metric, for comparing performances finer than divisions */
  value: number;
  metricLabel: string;
  current: string;
  /** How `current` was worked out, when it isn't simply what was logged. */
  note?: string;
  next: string | null;
};

export function rankExercise(exercise: Exercise, logs: WorkoutLog[], bodyweight: Bodyweight): Rank {
  const m = metricFor(exercise, logs, bodyweight);
  const starts = [0, ...m.thresholds];
  let tierIndex = 0;
  while (tierIndex < starts.length - 1 && m.value >= starts[tierIndex + 1]) tierIndex++;

  const tier = TIERS[tierIndex];
  if (tierIndex === TIERS.length - 1) {
    return {
      tierIndex, tier, division: null, title: tier.name, progress: 1, score: tierIndex, value: m.value,
      metricLabel: m.label, current: m.current, note: m.note, next: null,
    };
  }

  const lo = starts[tierIndex];
  const hi = starts[tierIndex + 1];
  const frac = Math.min(0.9999, (m.value - lo) / (hi - lo));
  const divIndex = Math.floor(frac * 3);
  const divStart = lo + ((hi - lo) * divIndex) / 3;
  const divEnd = lo + ((hi - lo) * (divIndex + 1)) / 3;
  return {
    tierIndex,
    tier,
    division: divIndex + 1,
    title: `${tier.name} ${divisionLabel(divIndex + 1)}`,
    progress: (m.value - divStart) / (divEnd - divStart),
    score: tierIndex + divIndex / 3,
    value: m.value,
    metricLabel: m.label,
    current: m.current,
    note: m.note,
    next: m.target(divEnd),
  };
}

export type SessionRank = { log: WorkoutLog; /** what this session alone earns */ own: Rank; /** your rank after it */ best: Rank };

/** Each session oldest → newest, with its own rank and your best rank up to that point. */
export function rankHistory(exercise: Exercise, logs: WorkoutLog[], bodyweight: Bodyweight): SessionRank[] {
  const chrono = [...logs].sort((a, b) => a.log_date.localeCompare(b.log_date) || a.created_at.localeCompare(b.created_at));
  return chrono.map((log, i) => ({
    log,
    own: rankExercise(exercise, [log], bodyweight),
    best: rankExercise(exercise, chrono.slice(0, i + 1), bodyweight),
  }));
}

/** Overall athlete rank: the average of your exercise ranks. */
export function overallRank(ranks: Rank[]): { title: string; tier: (typeof TIERS)[number] } {
  if (ranks.length === 0) return { title: 'Unranked', tier: TIERS[0] };
  const avg = ranks.reduce((s, r) => s + r.score, 0) / ranks.length;
  const tierIndex = Math.min(TIERS.length - 1, Math.floor(avg + 1e-6));
  const tier = TIERS[tierIndex];
  if (tierIndex === TIERS.length - 1) return { title: tier.name, tier };
  const div = divisionLabel(Math.min(2, Math.floor((avg - tierIndex) * 3 + 1e-6)) + 1);
  return { title: `${tier.name} ${div}`, tier };
}
