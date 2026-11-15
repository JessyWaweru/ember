import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { MealRow } from '@/components/meal-row';
import { pressFx, Rise } from '@/components/motion';
import { Button, Card, fmt, Glow, Icon, Num, PageHeader, Ring, Row, Screen, Stat, tap, Txt } from '@/components/ui';
import { WeekStrip } from '@/components/week-strip';
import { C, Radius, Space } from '@/constants/theme';
import { MEAL_TYPES, mealTypeNow } from '@/lib/catalog';
import { useMeals, useProfile, useRecentFoods, useWorkouts } from '@/lib/data';
import { addDays, dayStreaks, fromDateKey } from '@/lib/dates';
import { dayProgress, logsByDate } from '@/lib/habits';
import { relog, useMealActions } from '@/lib/meal-actions';
import type { Meal, MealType } from '@/lib/types';
import { useBudget } from '@/lib/use-budget';
import { useHabitData } from '@/lib/use-habit-data';
import { useToday } from '@/lib/use-today';

function MacroRing({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  const left = Math.round(goal - value);
  return (
    <Card style={{ flex: 1, alignItems: 'center', gap: Space.sm, padding: Space.md }}>
      <Ring size={64} stroke={7} progress={goal ? value / goal : 0} color={color}>
        <Txt variant="caption" style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{Math.round(value)}g</Txt>
      </Ring>
      <View style={{ alignItems: 'center' }}>
        <Txt variant="caption" style={{ fontWeight: '700' }}>{label}</Txt>
        <Txt variant="caption" color={left < 0 ? C.danger : C.textDim}>
          {left >= 0 ? `${left}g left` : `${-left}g over`}
        </Txt>
      </View>
    </Card>
  );
}

function greeting(name: string | null) {
  const h = new Date().getHours();
  const who = name ? `, ${name.split(' ')[0]}` : '';
  if (h < 5) return `Late one${who}. Choose wisely.`;
  if (h < 12) return `Morning${who}. Fuel up right.`;
  if (h < 17) return `Afternoon${who}. Stay on track.`;
  if (h < 22) return `Evening${who}. Close the day strong.`;
  return `Late one${who}. Choose wisely.`;
}

/** A tappable summary of another tab, so the first screen answers "how is today going?" at a glance. */
function Glance({ title, value, detail, color, progress, icon, onPress }: {
  title: string; value: string; detail: string; color: string; progress?: number; icon?: 'run'; onPress: () => void;
}) {
  return (
    <Card onPress={() => (tap(), onPress())} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: Space.md, padding: Space.md }}>
      {progress !== undefined ? (
        <Ring size={44} stroke={5} progress={progress} color={color}>
          <Txt style={{ fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{`${Math.round(progress * 100)}%`}</Txt>
        </Ring>
      ) : (
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: color + '22', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon ?? 'run'} size={22} color={color} />
        </View>
      )}
      <View style={{ flex: 1, gap: 1 }}>
        <Txt variant="caption" color={C.textDim} style={{ fontWeight: '700' }}>{title}</Txt>
        <Txt numberOfLines={1} style={{ fontWeight: '700' }}>{value}</Txt>
        <Txt variant="caption" color={C.textDim} numberOfLines={1}>{detail}</Txt>
      </View>
    </Card>
  );
}

export default function Today() {
  const today = useToday();
  // null = "follow today", so a screen left open overnight moves on to the new day by itself.
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;
  const pick = (d: string) => setPicked(d === today ? null : d);

  const profile = useProfile().data!;
  const budgets = useBudget();
  const dailyEaten = budgets.eaten;
  const logStreak = useMemo(() => dayStreaks(new Set(dailyEaten?.keys() ?? [])), [dailyEaten]);
  const { data: meals = [], isPending: mealsPending } = useMeals(date);
  const { data: before = [] } = useMeals(addDays(date, -1));
  const { data: workouts = [] } = useWorkouts();
  const { data: known = [] } = useRecentFoods();
  const { habits, logs: habitLogs } = useHabitData();
  const actions = useMealActions();

  const eaten = meals.reduce((s, m) => s + m.calories, 0);
  const burned = budgets.burnedOn(date);
  // Yesterday's leftovers (or overshoot, past a 200 kcal grace) carry into today's goal; exercise stays out of it.
  const carried = budgets.carriedOn(date);
  const goal = budgets.goalOn(date);
  const budget = goal + burned;
  const left = budget - eaten;
  const over = left < 0;
  const tone = over ? C.danger : C.accent;
  const macro = (k: 'protein' | 'carbs' | 'fat') => meals.reduce((s, m) => s + m[k], 0);

  // Habits and training, summarised for the day in view.
  const habitDay = useMemo(() => {
    const maps = new Map(habits.map((h) => [h.id, logsByDate(h.id, habitLogs)]));
    return dayProgress(habits, maps, date);
  }, [habits, habitLogs, date]);
  const weekStart = addDays(today, -fromDateKey(today).getDay());
  const sessionsThisWeek = workouts.filter((w) => w.log_date >= weekStart).length;
  const sessionsOnDay = workouts.filter((w) => w.log_date === date).length;

  // Your regulars for the meal you're most likely logging now, minus what's already on the day.
  const nowType: MealType = date === today ? mealTypeNow() : 'snack';
  const usuals = useMemo(() => {
    const have = new Set(meals.map((m) => m.name.trim().toLowerCase()));
    const fresh = known.filter((k) => !have.has(k.meal.name.trim().toLowerCase()));
    const fits = fresh.filter((k) => k.usual === nowType).sort((a, b) => b.times - a.times);
    const rest = fresh.filter((k) => k.usual !== nowType && k.times > 1).sort((a, b) => b.times - a.times);
    return (date === today ? [...fits, ...rest] : [...fresh].sort((a, b) => b.times - a.times)).slice(0, 8);
  }, [known, meals, nowType, date, today]);

  const label = (t: MealType) => MEAL_TYPES.find((m) => m.type === t)!.label;

  return (
    <Screen
      tabs
      style={{ paddingBottom: 120 }}
      floating={
        <Pressable
          accessibilityLabel="Log food"
          onPress={() => (tap(), router.push({ pathname: '/add-meal', params: { date } }))}
          style={({ pressed }) => [
            {
              flexDirection: 'row', alignItems: 'center', gap: Space.sm, height: 54, paddingHorizontal: Space.xl,
              borderRadius: Radius.pill, backgroundColor: C.accent,
              shadowColor: C.accent, shadowOpacity: 0.55, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 8,
            },
            pressFx(pressed, 0.95),
          ]}>
          <Icon name="plus" size={20} color="#fff" />
          <Txt variant="label" color="#fff">Log food</Txt>
        </Pressable>
      }>
      <PageHeader
        kicker="FUEL · BURN"
        title="Today"
        tagline={greeting(profile.display_name)}
        color={C.accent}
        right={
          <View style={{ alignItems: 'flex-end' }}>
            <Txt variant="label" color={logStreak.current ? C.accent : C.textDim}>{`🔥 ${logStreak.current}`}</Txt>
            <Txt variant="caption" color={C.textDim} style={{ fontSize: 11 }}>
              {`day logging streak${logStreak.best > logStreak.current ? ` · best ${logStreak.best}` : ''}`}
            </Txt>
          </View>
        }
      />

      <WeekStrip
        date={date}
        today={today}
        onChange={pick}
        color={C.accent}
        mark={(d) => {
          const had = d === date ? eaten : dailyEaten?.get(d) ?? 0;
          const cap = budgets.budgetOn(d);
          return { progress: cap ? had / cap : 0, color: had > cap ? C.danger : C.accent };
        }}
      />

      <Rise>
        <Card style={{ padding: Space.xl, gap: Space.lg }}>
          <Glow color={tone} />
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ gap: 2, flexShrink: 1 }}>
              <Txt variant="caption" color={tone} style={{ fontWeight: '800', letterSpacing: 1.5 }}>
                {over ? 'CALORIES OVER' : 'CALORIES LEFT'}
              </Txt>
              <Num variant="hero" value={Math.abs(left)} color={over ? C.danger : C.text} style={{ fontSize: 52, lineHeight: 58 }} />
              <Txt color={C.textDim}>{`of ${fmt(budget)} for ${date === today ? 'today' : 'the day'}`}</Txt>
            </View>
            <Ring size={112} stroke={12} progress={budget ? eaten / budget : 0} color={tone}>
              <Txt variant="label" style={{ fontSize: 20, fontVariant: ['tabular-nums'] }}>{`${budget ? Math.round((eaten / budget) * 100) : 0}%`}</Txt>
              <Txt variant="caption" color={C.textDim} style={{ fontSize: 11 }}>eaten</Txt>
            </Ring>
          </Row>
          <View style={{ height: 1, backgroundColor: C.border }} />
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Stat label="eaten" value={fmt(eaten)} />
            <Stat label="burned" value={`+${fmt(burned)}`} color={burned ? C.burn : undefined} align="center" />
            <View style={{ alignItems: 'flex-end', gap: 1 }}>
              <Txt variant="label" style={{ fontVariant: ['tabular-nums'] }}>{fmt(goal)}</Txt>
              <Txt variant="caption" color={C.textDim}>goal</Txt>
              {carried ? (
                <Txt variant="caption" color={carried > 0 ? C.accent : C.danger} style={{ fontSize: 11 }}>
                  {`${carried > 0 ? '+' : '−'}${fmt(Math.abs(carried))} carried`}
                </Txt>
              ) : null}
            </View>
          </Row>
        </Card>
      </Rise>

      <Rise delay={50}>
        <Row gap={Space.md}>
          <MacroRing label="Protein" value={macro('protein')} goal={profile.protein_goal} color={C.protein} />
          <MacroRing label="Carbs" value={macro('carbs')} goal={profile.carbs_goal} color={C.carbs} />
          <MacroRing label="Fat" value={macro('fat')} goal={profile.fat_goal} color={C.fat} />
        </Row>
      </Rise>

      <Rise delay={100}>
        <Row gap={Space.md}>
          <Glance
            title="Habits"
            color={C.habit}
            progress={habitDay.total ? habitDay.credit / habitDay.total : 0}
            value={habitDay.total ? `${habitDay.done} of ${habitDay.total} done` : 'None set'}
            detail={habitDay.total && habitDay.done === habitDay.total ? 'Perfect day ✨' : habitDay.total ? `${habitDay.total - habitDay.done} to go` : 'Add your first'}
            onPress={() => router.navigate('/habits')}
          />
          <Glance
            title="Training"
            color={C.burn}
            icon="run"
            value={sessionsOnDay ? `${fmt(burned)} kcal` : date === today ? 'Nothing yet' : 'Rest day'}
            detail={`${sessionsThisWeek} this week`}
            onPress={() => router.navigate('/train')}
          />
        </Row>
      </Rise>

      {usuals.length ? (
        <Rise delay={150} style={{ gap: Space.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt variant="caption" color={C.textDim} style={{ fontWeight: '700', letterSpacing: 1 }}>YOUR USUALS</Txt>
            <Txt variant="caption" color={C.textFaint}>one tap to log</Txt>
          </Row>
          {/* Bleeds to the screen edges so the row scrolls under them instead of being clipped by the page padding. */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -Space.lg }}
            contentContainerStyle={{ gap: Space.sm, paddingHorizontal: Space.lg }}>
            {usuals.map(({ meal, usual: type }) => {
              return (
                <Pressable
                  key={meal.id}
                  disabled={actions.logging}
                  onPress={() => (tap(), actions.log([relog(meal, { log_date: date, meal_type: type })], `Logged ${meal.name} to ${label(type).toLowerCase()}`))}
                  style={({ pressed }) => [
                    {
                      flexDirection: 'row', alignItems: 'center', gap: Space.sm, backgroundColor: C.card, borderRadius: Radius.pill,
                      borderWidth: 1, borderColor: C.border, paddingLeft: Space.sm, paddingRight: Space.md, paddingVertical: Space.sm, maxWidth: 240,
                    },
                    pressFx(pressed, 0.95),
                  ]}>
                  <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="plus" size={13} color={C.accent} />
                  </View>
                  <Txt variant="caption" numberOfLines={1} style={{ fontWeight: '600', flexShrink: 1 }}>{meal.name}</Txt>
                  <Txt variant="caption" color={C.textDim} style={{ fontVariant: ['tabular-nums'] }}>{meal.calories}</Txt>
                </Pressable>
              );
            })}
          </ScrollView>
        </Rise>
      ) : null}

      {MEAL_TYPES.map(({ type, label: name, emoji }, i) => {
        const items = meals.filter((m) => m.meal_type === type);
        const kcal = items.reduce((s, m) => s + m.calories, 0);
        const again: Meal[] = items.length === 0 && !mealsPending ? before.filter((m) => m.meal_type === type) : [];
        return (
          <Rise key={type} delay={200 + i * 40}>
            <Card style={{ gap: Space.xs }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt variant="heading">{`${emoji}  ${name}`}</Txt>
                <Row gap={Space.md}>
                  {kcal ? <Txt color={C.textDim} style={{ fontVariant: ['tabular-nums'] }}>{`${fmt(kcal)} kcal`}</Txt> : null}
                  <Button small variant="secondary" title="+ Add" onPress={() => router.push({ pathname: '/add-meal', params: { date, type } })} />
                </Row>
              </Row>
              {items.map((m) => <MealRow key={m.id} meal={m} />)}
              {again.length ? (
                <Pressable
                  disabled={actions.logging}
                  onPress={() =>
                    (tap(), actions.log(again.map((m) => relog(m, { log_date: date, meal_type: type })), `Repeated ${name.toLowerCase()} from the day before`))
                  }
                  style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingTop: Space.sm }, pressFx(pressed)]}>
                  <Icon name="repeat" size={15} color={C.textDim} />
                  <Txt variant="caption" color={C.textDim} numberOfLines={1} style={{ flex: 1 }}>
                    {`Same as ${date === today ? 'yesterday' : 'the day before'}: ${again[0].name}${again.length > 1 ? ` +${again.length - 1} more` : ''}`}
                  </Txt>
                  <Txt variant="caption" color={C.textDim} style={{ fontVariant: ['tabular-nums'] }}>{`${fmt(again.reduce((s, m) => s + m.calories, 0))} kcal`}</Txt>
                </Pressable>
              ) : null}
            </Card>
          </Rise>
        );
      })}

      <Txt variant="caption" color={C.textFaint} style={{ textAlign: 'center' }}>Tap an entry to edit it, hold to delete.</Txt>
    </Screen>
  );
}
