import { useState } from 'react';
import { View } from 'react-native';

import { dialog } from '@/components/dialog';
import { Button, Card, Chip, Field, Row, Segmented, Txt } from '@/components/ui';
import { C, Space } from '@/constants/theme';
import { useLogWeight, useUpdateProfile } from '@/lib/data';
import { ACTIVITY_LABEL, recommendTargets, WEEK_ORDER, WEEKDAY_NAMES } from '@/lib/nutrition';
import type { ActivityLevel, GoalType, Profile, Sex } from '@/lib/types';
import { sound } from '@/lib/sound';

const str = (n: number | null | undefined) => (n == null ? '' : String(n));

type Spread = 'same' | 'day';

export function GoalsForm({ profile, submitLabel, onDone }: { profile: Profile; submitLabel: string; onDone: () => void }) {
  const [sex, setSex] = useState<Sex>(profile.sex ?? 'male');
  const [birthYear, setBirthYear] = useState(str(profile.birth_year));
  const [height, setHeight] = useState(str(profile.height_cm));
  const [weight, setWeight] = useState(str(profile.weight_kg));
  const [goalWeight, setGoalWeight] = useState(str(profile.goal_weight_kg));
  const [activity, setActivity] = useState<ActivityLevel>(profile.activity_level ?? 'light');
  const [goal, setGoal] = useState<GoalType>(profile.goal_type ?? 'lose');
  const [targets, setTargets] = useState({
    calories: str(profile.calorie_goal),
    protein: str(profile.protein_goal),
    carbs: str(profile.carbs_goal),
    fat: str(profile.fat_goal),
  });

  // Per-weekday calorie goals, Sunday first like getDay(); '' = that day uses the usual goal above.
  // `day_calorie_goals` is undefined until supabase/updates/003 adds the column.
  const dayGoalsReady = profile.day_calorie_goals !== undefined;
  const [dayGoals, setDayGoals] = useState<string[]>(() =>
    Array.from({ length: 7 }, (_, d) => str(profile.day_calorie_goals?.[d]))
  );
  const [spread, setSpread] = useState<Spread>(profile.day_calorie_goals?.some((g) => g != null) ? 'day' : 'same');

  const update = useUpdateProfile();
  const logWeight = useLogWeight();

  const stats = { birthYear: Number(birthYear), heightCm: Number(height), weightKg: Number(weight) };
  const statsValid = stats.birthYear > 1900 && stats.heightCm > 50 && stats.weightKg > 20;

  function calculate() {
    if (!statsValid) return dialog('Fill in your stats', 'Birth year, height and weight are needed.');
    const t = recommendTargets({ sex, activity, goal, ...stats });
    setTargets({ calories: String(t.calories), protein: String(t.protein), carbs: String(t.carbs), fat: String(t.fat) });
  }

  function pickSpread(next: Spread) {
    if (next === 'day' && !dayGoalsReady) {
      return dialog('One-time setup needed', 'Run supabase/updates/003-day-calorie-goals.sql in the Supabase SQL Editor, then try again.');
    }
    setSpread(next);
  }

  async function save() {
    const calorie_goal = Number(targets.calories);
    if (!calorie_goal) return dialog('Set a calorie goal', 'Tap "Calculate" or type one in.');

    let day_calorie_goals: (number | null)[] | null = null;
    if (spread === 'day') {
      const parsed = dayGoals.map((v) => (v.trim() ? Math.round(Number(v)) : null));
      const bad = parsed.findIndex((g) => g !== null && !(g > 0));
      if (bad !== -1) return dialog('Check your daily goals', `${WEEKDAY_NAMES[bad]} needs a number of calories, or leave it blank to use ${calorie_goal} kcal.`);
      // Every day blank is the same as one goal for every day.
      if (parsed.some((g) => g !== null)) day_calorie_goals = parsed;
    }

    try {
      await update.mutateAsync({
        sex,
        birth_year: stats.birthYear || null,
        height_cm: stats.heightCm || null,
        goal_weight_kg: Number(goalWeight) || null,
        activity_level: activity,
        goal_type: goal,
        calorie_goal,
        protein_goal: Number(targets.protein) || 0,
        carbs_goal: Number(targets.carbs) || 0,
        fat_goal: Number(targets.fat) || 0,
        // Left out before update 003, so goals still save without the column.
        ...(dayGoalsReady ? { day_calorie_goals } : {}),
        onboarded: true,
      });
      if (stats.weightKg && stats.weightKg !== profile.weight_kg) await logWeight.mutateAsync(stats.weightKg);
      sound.success();
      onDone();
    } catch (e) {
      dialog('Could not save', (e as Error).message);
    }
  }

  return (
    <View style={{ gap: Space.lg }}>
      <Card style={{ gap: Space.md }}>
        <Txt variant="heading">About you</Txt>
        <Segmented value={sex} onChange={setSex} options={[{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]} />
        <Row gap={Space.md}>
          <Field style={{ flex: 1 }} label="Birth year" keyboardType="number-pad" value={birthYear} onChangeText={setBirthYear} placeholder="2000" />
          <Field style={{ flex: 1 }} label="Height" suffix="cm" keyboardType="decimal-pad" value={height} onChangeText={setHeight} placeholder="175" />
        </Row>
        <Row gap={Space.md}>
          <Field style={{ flex: 1 }} label="Weight" suffix="kg" keyboardType="decimal-pad" value={weight} onChangeText={setWeight} placeholder="75" />
          <Field style={{ flex: 1 }} label="Goal weight" suffix="kg" keyboardType="decimal-pad" value={goalWeight} onChangeText={setGoalWeight} placeholder="70" />
        </Row>
      </Card>

      <Card style={{ gap: Space.md }}>
        <Txt variant="heading">Activity</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
          {(Object.keys(ACTIVITY_LABEL) as ActivityLevel[]).map((a) => (
            <Chip key={a} label={ACTIVITY_LABEL[a]} active={activity === a} onPress={() => setActivity(a)} />
          ))}
        </View>
        <Txt variant="heading" style={{ marginTop: Space.sm }}>Goal</Txt>
        <Segmented
          value={goal}
          onChange={setGoal}
          options={[{ value: 'lose', label: 'Lose' }, { value: 'maintain', label: 'Maintain' }, { value: 'gain', label: 'Gain' }]}
        />
      </Card>

      <Card style={{ gap: Space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt variant="heading">Daily targets</Txt>
          <Button title="Calculate" variant="secondary" onPress={calculate} style={{ height: 36 }} />
        </Row>
        <Field
          label={spread === 'day' ? 'Usual calories' : 'Calories'}
          suffix="kcal"
          keyboardType="number-pad"
          value={targets.calories}
          onChangeText={(v) => setTargets({ ...targets, calories: v })}
        />
        <Segmented
          value={spread}
          onChange={pickSpread}
          options={[{ value: 'same', label: 'Same every day' }, { value: 'day', label: 'Varies by day' }]}
        />
        {spread === 'day' ? (
          <View style={{ gap: Space.sm }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Space.sm }}>
              {WEEK_ORDER.map((d) => (
                <Field
                  key={d}
                  style={{ flexBasis: '30%', flexGrow: 0, flexShrink: 1, minWidth: 90 }}
                  label={WEEKDAY_NAMES[d].slice(0, 3)}
                  suffix="kcal"
                  keyboardType="number-pad"
                  value={dayGoals[d]}
                  placeholder={targets.calories || undefined}
                  onChangeText={(v) => setDayGoals(dayGoals.map((g, i) => (i === d ? v : g)))}
                />
              ))}
            </View>
            <Txt variant="caption" color={C.textDim}>
              Days left blank use your usual goal. Leftovers and overshoot still carry into the next day.
            </Txt>
          </View>
        ) : null}
        {profile.onboarded ? (
          <Txt variant="caption" color={C.textFaint}>
            A new calorie goal applies from today. Past days keep the goal they had.
          </Txt>
        ) : null}
        <Row gap={Space.md}>
          <Field style={{ flex: 1 }} label="Protein" suffix="g" keyboardType="number-pad" value={targets.protein} onChangeText={(v) => setTargets({ ...targets, protein: v })} />
          <Field style={{ flex: 1 }} label="Carbs" suffix="g" keyboardType="number-pad" value={targets.carbs} onChangeText={(v) => setTargets({ ...targets, carbs: v })} />
          <Field style={{ flex: 1 }} label="Fat" suffix="g" keyboardType="number-pad" value={targets.fat} onChangeText={(v) => setTargets({ ...targets, fat: v })} />
        </Row>
        <Txt variant="caption" color={C.textDim}>
          Calculated with the Mifflin-St Jeor formula. Exercise you log is added back on top of this goal.
        </Txt>
      </Card>

      <Button title={submitLabel} onPress={save} loading={update.isPending || logWeight.isPending} />
    </View>
  );
}
