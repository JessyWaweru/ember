import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { MealRow } from '@/components/meal-row';
import { pressFx, Rise } from '@/components/motion';
import { WeightChart } from '@/components/weight-chart';
import { Bar, Button, Card, Divider, fmt, Icon, IconTile, PageHeader, Pill, Row, Screen, Segmented, Stat, tap, Txt } from '@/components/ui';
import { C, glowShadow, gradient, Heat, Space } from '@/constants/theme';
import { useMealsRange, useProfile, useWeights } from '@/lib/data';
import { addDays, dateRange, fromDateKey, prettyDay } from '@/lib/dates';
import { isOverBudget } from '@/lib/nutrition';
import type { Meal } from '@/lib/types';
import { useBudget } from '@/lib/use-budget';
import { useToday } from '@/lib/use-today';

const CHART_H = 140;
type Span = '7' | '30' | '90';

function CaloriesChart({ days, totals, baseOn, budgetOn, selected, onSelect }: {
  days: string[]; totals: Map<string, number>; baseOn: (d: string) => number; budgetOn: (d: string) => number; selected: string; onSelect: (d: string) => void;
}) {
  // Each day's own goal (it can differ by weekday). One goal for every shown day draws as a single line.
  const goals = days.map(baseOn);
  const goal = goals[0] ?? 0;
  const oneGoal = goals.every((g) => g === goal);
  const max = Math.max(Math.max(...goals, 0) * 1.25, ...days.map((d) => totals.get(d) ?? 0));
  const goalY = (goal / max) * CHART_H;
  const showEvery = days.length > 31 ? 15 : days.length > 14 ? 7 : 1;
  const had = totals.get(selected) ?? 0;
  const selBudget = budgetOn(selected);
  const diff = selBudget - had;
  const selOver = isOverBudget(had, selBudget);

  return (
    <View style={{ gap: Space.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ gap: 2 }}>
          <Txt variant="caption" color={C.textDim} style={{ fontSize: 12 }}>{prettyDay(selected)}</Txt>
          <Txt variant="num">
            {fmt(had)}
            <Txt variant="caption" color={C.textFaint} style={{ fontWeight: '600' }}> kcal</Txt>
          </Txt>
        </View>
        {had ? (
          <Pill
            label={selOver ? `${fmt(-diff)} over` : diff < 0 ? 'On budget' : `${fmt(diff)} under`}
            color={selOver ? C.danger : C.burn}
          />
        ) : null}
      </Row>
      <View style={{ height: CHART_H, flexDirection: 'row', alignItems: 'flex-end', gap: days.length > 31 ? 1 : 2 }}>
        {/* goal reference line */}
        {oneGoal ? (
          <View
            pointerEvents="none"
            style={{ position: 'absolute', left: 0, right: 0, bottom: goalY, borderTopWidth: 1, borderStyle: 'dashed', borderColor: C.lineStrong }}
          />
        ) : null}
        {days.map((d, i) => {
          const v = totals.get(d) ?? 0;
          const active = d === selected;
          const over = isOverBudget(v, budgetOn(d));
          return (
            // The hit target is the full column height, not just the bar.
            <Pressable key={d} onPress={() => onSelect(d)} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
              {/* goals that change by weekday: a short mark at each day's own goal */}
              {oneGoal ? null : (
                <View
                  pointerEvents="none"
                  style={{ position: 'absolute', left: 0, right: 0, bottom: (goals[i] / max) * CHART_H, height: 1, backgroundColor: C.lineStrong }}
                />
              )}
              <View
                style={[
                  { height: Math.max(v ? 4 : 0, (v / max) * CHART_H), borderRadius: days.length > 31 ? 2 : 6 },
                  // The picked day burns at full heat; the rest sit back. A day over its budget (past the 200 kcal grace)
                  // is red either way, so a glance tells you how the stretch went.
                  active
                    ? [
                        over
                          ? gradient(`linear-gradient(180deg, #FF8A7A 0%, ${C.danger} 100%)`)
                          : gradient(`linear-gradient(180deg, ${Heat[0]} 0%, ${Heat[1]} 55%, ${Heat[2]} 100%)`),
                        glowShadow(over ? C.danger : C.accent, 10, 0.55),
                      ]
                    : { backgroundColor: over ? C.danger + '8C' : C.accent + '59' },
                ]}
              />
            </Pressable>
          );
        })}
      </View>
      <Row gap={days.length > 31 ? 1 : 2}>
        {days.map((d, i) => (
          <Txt key={d} variant="caption" color={C.textFaint} numberOfLines={1} style={{ flex: 1, fontSize: 10, textAlign: 'center', overflow: 'visible' }}>
            {(days.length - 1 - i) % showEvery === 0 ? String(fromDateKey(d).getDate()) : ''}
          </Txt>
        ))}
      </Row>
      <Txt variant="caption" color={C.textFaint}>
        {`${oneGoal ? `Dashed line: ${fmt(goal)} kcal goal.` : "Lines: each day's goal."} Red: over that day's budget. Tap a bar for that day.`}
      </Txt>
    </View>
  );
}

function Tile({ label, value, unit, color }: { label: string; value: string; unit: string; color?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Txt variant="caption" color={C.textDim} style={{ fontSize: 12, fontWeight: '600' }}>{label}</Txt>
      <Txt variant="title" color={color} style={{ fontSize: 21, fontVariant: ['tabular-nums'] }}>{value}</Txt>
      <Txt style={{ fontSize: 11, fontWeight: '600' }} color={C.textFaint}>{unit}</Txt>
    </View>
  );
}

function MacroAvg({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt variant="caption" color={C.textDim}>{label}</Txt>
        <Txt variant="caption" style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{`${Math.round(value)}g`}</Txt>
      </Row>
      <Bar progress={goal ? value / goal : 0} color={color} height={5} />
    </View>
  );
}

export default function History() {
  const [span, setSpan] = useState<Span>('7');
  const [selected, setSelected] = useState<string | null>(null);
  // Which day's meals are showing; until you pick, the most recent day is open.
  const [picked, setOpen] = useState<string | null | undefined>(undefined);
  const [shown, setShown] = useState(10);
  const today = useToday();
  const start = addDays(today, -(Number(span) - 1));
  const days = useMemo(() => dateRange(start, today), [start, today]);

  const profile = useProfile().data!;
  const budgets = useBudget();
  const { data: meals = [] } = useMealsRange(start, today);
  const { data: weights = [] } = useWeights();

  const byDay = useMemo(() => {
    const m = new Map<string, Meal[]>();
    for (const meal of meals) m.set(meal.log_date, [...(m.get(meal.log_date) ?? []), meal]);
    return m;
  }, [meals]);
  const totals = useMemo(
    () => new Map([...byDay].map(([d, ms]) => [d, ms.reduce((s, x) => s + x.calories, 0)])),
    [byDay]
  );

  const logged = days.filter((d) => totals.has(d));
  const perDay = (pick: (m: Meal) => number) => (logged.length ? meals.reduce((s, m) => s + pick(m), 0) / logged.length : 0);
  const avg = Math.round(perDay((m) => m.calories));
  const onBudget = logged.filter((d) => !isOverBudget(totals.get(d)!, budgets.budgetOn(d))).length;
  const burned = days.reduce((s, d) => s + budgets.burnedOn(d), 0);
  const sel = selected ?? today;
  const listed = [...days].reverse().filter((d) => byDay.has(d));
  const open = picked === undefined ? listed[0] ?? null : picked;

  return (
    <Screen tabs tint={C.fat}>
      <PageHeader kicker="Look back" title="History" tagline="Every meal, every trend, every kilo." color={C.fat} />
      <Segmented
        color={C.fat}
        value={span}
        onChange={(v) => {
          setSpan(v);
          setSelected(null);
          setShown(10);
        }}
        options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]}
      />

      <Rise>
        <Card style={{ gap: Space.lg }}>
          <Row style={{ alignItems: 'flex-start' }} gap={0}>
            <Tile label="Daily average" value={fmt(avg)} unit="kcal" />
            <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: C.line }} />
            <Tile label="On budget" value={String(onBudget)} unit={`of ${logged.length} days`} color={onBudget === logged.length && logged.length ? C.burn : undefined} />
            <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: C.line }} />
            <Tile label="Burned" value={fmt(burned)} unit="kcal" color={C.burn} />
          </Row>
          <Divider />
          <CaloriesChart
            days={days}
            totals={totals}
            baseOn={budgets.baseOn}
            budgetOn={budgets.budgetOn}
            selected={sel}
            onSelect={(d) => {
              setSelected(d);
              if (byDay.has(d)) setOpen(d);
            }}
          />
          {logged.length ? (
            <View style={{ gap: Space.md }}>
              <Divider />
              <Txt variant="kicker" color={C.textDim}>Average day</Txt>
              <Row gap={Space.lg}>
                <MacroAvg label="Protein" value={perDay((m) => m.protein)} goal={profile.protein_goal} color={C.protein} />
                <MacroAvg label="Carbs" value={perDay((m) => m.carbs)} goal={profile.carbs_goal} color={C.carbs} />
                <MacroAvg label="Fat" value={perDay((m) => m.fat)} goal={profile.fat_goal} color={C.fat} />
              </Row>
              <Txt variant="caption" color={C.textFaint}>{`Across the ${logged.length} day${logged.length === 1 ? '' : 's'} you logged out of ${days.length}. Bars fill toward your daily targets.`}</Txt>
            </View>
          ) : null}
        </Card>
      </Rise>

      <Rise delay={60}>
        <Card style={{ gap: Space.sm }}>
          <Row gap={Space.md}>
            <IconTile icon="scale" color={C.fat} />
            <Txt variant="heading" style={{ flex: 1 }}>Weight</Txt>
            <Button small variant="secondary" title="+ Log" onPress={() => router.push('/weight')} />
          </Row>
          {weights.length ? (
            <WeightChart weights={weights} goalKg={profile.goal_weight_kg} />
          ) : (
            <Txt color={C.textDim}>No weigh-ins yet. Log one to start your trend.</Txt>
          )}
        </Card>
      </Rise>

      {listed.length ? (
        <Txt variant="kicker" color={C.textDim} style={{ marginTop: Space.sm }}>Day by day</Txt>
      ) : null}
      {listed.slice(0, shown).map((d) => {
        const had = totals.get(d) ?? 0;
        const cap = budgets.budgetOn(d);
        const over = isOverBudget(had, cap);
        const isOpen = open === d;
        return (
          <Card key={d} style={{ gap: Space.sm, padding: Space.md }}>
            <Pressable onPress={() => (tap(), setOpen(isOpen ? null : d))} style={({ pressed }) => [{ gap: Space.sm }, pressFx(pressed, 0.99)]}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt style={{ fontWeight: '700' }}>{prettyDay(d)}</Txt>
                <Row gap={Space.sm}>
                  <Txt variant="num" color={over ? C.danger : C.text} style={{ fontSize: 14 }}>{fmt(had)}</Txt>
                  <Txt variant="caption" color={C.textDim} style={{ fontVariant: ['tabular-nums'] }}>{`/ ${fmt(cap)}`}</Txt>
                  <View style={{ transform: [{ rotate: isOpen ? '90deg' : '0deg' }] }}>
                    <Icon name="chevronRight" size={12} color={C.textFaint} />
                  </View>
                </Row>
              </Row>
              <Bar progress={cap ? had / cap : 0} color={over ? C.danger : C.accent} height={5} />
            </Pressable>
            {isOpen ? (
              <View>
                {byDay.get(d)!.map((m) => <MealRow key={m.id} meal={m} />)}
                <Row gap={Space.lg} style={{ paddingTop: Space.sm }}>
                  <Stat label="protein" value={`${Math.round(byDay.get(d)!.reduce((s, m) => s + m.protein, 0))}g`} />
                  <Stat label="carbs" value={`${Math.round(byDay.get(d)!.reduce((s, m) => s + m.carbs, 0))}g`} />
                  <Stat label="fat" value={`${Math.round(byDay.get(d)!.reduce((s, m) => s + m.fat, 0))}g`} />
                  {budgets.burnedOn(d) ? <Stat label="burned" value={fmt(budgets.burnedOn(d))} color={C.burn} /> : null}
                  <View style={{ flex: 1, alignItems: 'flex-end' }}>
                    <Button small variant="secondary" title="+ Add" onPress={() => router.push({ pathname: '/add-meal', params: { date: d } })} />
                  </View>
                </Row>
              </View>
            ) : null}
          </Card>
        );
      })}
      {listed.length > shown ? (
        <Button variant="ghost" title={`Show ${Math.min(10, listed.length - shown)} more days`} onPress={() => setShown(shown + 10)} />
      ) : null}
      {logged.length === 0 ? <Button title="Log your first meal" onPress={() => router.push('/add-meal')} /> : null}
    </Screen>
  );
}
