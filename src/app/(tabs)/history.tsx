import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { MealRow } from '@/components/meal-row';
import { pressFx, Rise } from '@/components/motion';
import { WeightChart } from '@/components/weight-chart';
import { Bar, Button, Card, fmt, Icon, PageHeader, Row, Screen, Segmented, Stat, tap, Txt } from '@/components/ui';
import { C, Space } from '@/constants/theme';
import { useMealsRange, useProfile, useWeights } from '@/lib/data';
import { addDays, dateRange, fromDateKey, prettyDay } from '@/lib/dates';
import type { Meal } from '@/lib/types';
import { useBudget } from '@/lib/use-budget';
import { useToday } from '@/lib/use-today';

const CHART_H = 140;
type Span = '7' | '30' | '90';

function CaloriesChart({ days, totals, goal, budgetOn, selected, onSelect }: {
  days: string[]; totals: Map<string, number>; goal: number; budgetOn: (d: string) => number; selected: string; onSelect: (d: string) => void;
}) {
  const max = Math.max(goal * 1.25, ...days.map((d) => totals.get(d) ?? 0));
  const goalY = (goal / max) * CHART_H;
  const showEvery = days.length > 31 ? 15 : days.length > 14 ? 7 : 1;
  const had = totals.get(selected) ?? 0;
  const diff = budgetOn(selected) - had;

  return (
    <View style={{ gap: Space.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt color={C.textDim}>
          <Txt style={{ fontWeight: '700' }}>{`${fmt(had)} kcal`}</Txt>
          {`  ·  ${prettyDay(selected)}`}
        </Txt>
        {had ? (
          <Txt variant="caption" color={diff < 0 ? C.danger : C.burn} style={{ fontWeight: '700' }}>
            {diff < 0 ? `${fmt(-diff)} over` : `${fmt(diff)} under`}
          </Txt>
        ) : null}
      </Row>
      <View style={{ height: CHART_H, flexDirection: 'row', alignItems: 'flex-end', gap: days.length > 31 ? 1 : 2 }}>
        {/* goal reference line */}
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, bottom: goalY, borderTopWidth: 1, borderStyle: 'dashed', borderColor: C.textFaint }}
        />
        {days.map((d) => {
          const v = totals.get(d) ?? 0;
          const active = d === selected;
          return (
            // The hit target is the full column height, not just the bar.
            <Pressable key={d} onPress={() => onSelect(d)} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
              <View
                style={{
                  height: Math.max(v ? 3 : 0, (v / max) * CHART_H),
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                  // A day over its budget shows red, so a glance tells you how the stretch went.
                  backgroundColor: v > budgetOn(d) ? C.danger : C.accent,
                  opacity: active ? 1 : 0.5,
                }}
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
      <Txt variant="caption" color={C.textFaint}>{`Dashed line: ${fmt(goal)} kcal goal. Red: over that day's budget. Tap a bar for that day.`}</Txt>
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
  const onBudget = logged.filter((d) => totals.get(d)! <= budgets.budgetOn(d)).length;
  const burned = days.reduce((s, d) => s + budgets.burnedOn(d), 0);
  const sel = selected ?? today;
  const listed = [...days].reverse().filter((d) => byDay.has(d));
  const open = picked === undefined ? listed[0] ?? null : picked;

  return (
    <Screen tabs>
      <PageHeader kicker="LOOK BACK" title="History" tagline="Every meal, every trend, every kilo." color={C.fat} />
      <Segmented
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
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View>
              <Txt variant="caption" color={C.textDim}>Daily average</Txt>
              <Txt variant="title" style={{ fontVariant: ['tabular-nums'] }}>{fmt(avg)}</Txt>
            </View>
            <View style={{ alignItems: 'center' }}>
              <Txt variant="caption" color={C.textDim}>On budget</Txt>
              <Txt variant="title" style={{ fontVariant: ['tabular-nums'] }}>
                {onBudget}
                <Txt variant="heading" color={C.textDim}>{`/${logged.length}`}</Txt>
              </Txt>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Txt variant="caption" color={C.textDim}>Burned</Txt>
              <Txt variant="title" color={C.burn} style={{ fontVariant: ['tabular-nums'] }}>{fmt(burned)}</Txt>
            </View>
          </Row>
          <CaloriesChart
            days={days}
            totals={totals}
            goal={profile.calorie_goal}
            budgetOn={budgets.budgetOn}
            selected={sel}
            onSelect={(d) => {
              setSelected(d);
              if (byDay.has(d)) setOpen(d);
            }}
          />
          {logged.length ? (
            <View style={{ gap: Space.sm }}>
              <Txt variant="caption" color={C.textDim} style={{ fontWeight: '700', letterSpacing: 1 }}>AVERAGE DAY</Txt>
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
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt variant="heading">⚖️ Weight</Txt>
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
        <Txt variant="caption" color={C.textDim} style={{ fontWeight: '700', letterSpacing: 1, marginTop: Space.sm }}>DAY BY DAY</Txt>
      ) : null}
      {listed.slice(0, shown).map((d) => {
        const had = totals.get(d) ?? 0;
        const cap = budgets.budgetOn(d);
        const isOpen = open === d;
        return (
          <Card key={d} style={{ gap: Space.sm, padding: Space.md }}>
            <Pressable onPress={() => (tap(), setOpen(isOpen ? null : d))} style={({ pressed }) => [{ gap: Space.sm }, pressFx(pressed, 0.99)]}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt style={{ fontWeight: '700' }}>{prettyDay(d)}</Txt>
                <Row gap={Space.sm}>
                  <Txt color={had > cap ? C.danger : C.text} style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{fmt(had)}</Txt>
                  <Txt variant="caption" color={C.textDim} style={{ fontVariant: ['tabular-nums'] }}>{`/ ${fmt(cap)}`}</Txt>
                  <View style={{ transform: [{ rotate: isOpen ? '90deg' : '0deg' }] }}>
                    <Icon name="chevronRight" size={12} color={C.textFaint} />
                  </View>
                </Row>
              </Row>
              <Bar progress={cap ? had / cap : 0} color={had > cap ? C.danger : C.accent} height={5} />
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
