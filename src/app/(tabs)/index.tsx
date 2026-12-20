import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { MealRow } from '@/components/meal-row';
import { pressFx, Rise } from '@/components/motion';
import { openQuickAdd } from '@/components/quick-add';
import { Bar, Card, Divider, fmt, Icon, IconButton, IconTile, Num, Ring, Row, Screen, tap, Txt, type IconName } from '@/components/ui';
import { WeekStrip } from '@/components/week-strip';
import { C, glowShadow, gradient, Gutter, heatGradient, Radius, Space } from '@/constants/theme';
import { MEAL_TYPES, mealTypeNow } from '@/lib/catalog';
import { useExercises, useMeals, useProfile, useRecentFoods, useWorkouts } from '@/lib/data';
import { addDays, dayStreaks, fromDateKey } from '@/lib/dates';
import { dayProgress, logsByDate } from '@/lib/habits';
import { relog, useMealActions } from '@/lib/meal-actions';
import { isOverBudget } from '@/lib/nutrition';
import { countSessions } from '@/lib/sessions';
import type { Meal, MealType } from '@/lib/types';
import { useBudget } from '@/lib/use-budget';
import { useHabitData } from '@/lib/use-habit-data';
import { useToday } from '@/lib/use-today';

function greeting(name: string | null) {
  const h = new Date().getHours();
  const who = name ? `, ${name.split(' ')[0]}` : '';
  if (h < 5) return `Late one${who}. Choose wisely.`;
  if (h < 12) return `Morning${who}. Fuel up right.`;
  if (h < 17) return `Afternoon${who}. Stay on track.`;
  if (h < 22) return `Evening${who}. Close the day strong.`;
  return `Late one${who}. Choose wisely.`;
}

const DIAL = 216;

/** The calorie dial: a heat ring inside a faint ring of tick marks, with the number that matters at its centre. */
function Dial({ progress, over, left, budget, isToday }: { progress: number; over: boolean; left: number; budget: number; isToday: boolean }) {
  const outer = DIAL + 34;
  return (
    <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
      {/* the light the coal gives off */}
      <View
        pointerEvents="none"
        style={[
          { position: 'absolute', width: outer + 60, height: outer + 60, borderRadius: (outer + 60) / 2 },
          gradient(`radial-gradient(circle, ${over ? C.danger : C.accent}30 0%, ${over ? C.danger : C.accent}00 68%)`),
        ]}
      />
      <Svg width={outer} height={outer} style={{ position: 'absolute' }}>
        <Circle cx={outer / 2} cy={outer / 2} r={outer / 2 - 3} stroke="rgba(255,255,255,0.16)" strokeWidth={5} strokeDasharray="1.5 9.5" fill="none" />
      </Svg>
      <Ring size={DIAL} stroke={17} progress={progress} color={C.danger} heat={!over} glow tip>
        <Txt variant="kicker" color={over ? C.danger : C.accent}>{over ? 'kcal over' : 'kcal left'}</Txt>
        <Num variant="hero" value={over ? Math.abs(left) : Math.max(0, left)} color={over ? C.danger : C.text} style={{ fontSize: 46, lineHeight: 56 }} />
        <Txt variant="caption" color={C.textDim}>{`of ${fmt(budget)} ${isToday ? 'today' : 'that day'}`}</Txt>
      </Ring>
    </View>
  );
}

function DialStat({ icon, color, label, value, note, noteColor }: { icon: IconName; color: string; label: string; value: string; note?: string; noteColor?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 3 }}>
      <Row gap={5}>
        <Icon name={icon} size={13} color={color} />
        <Txt variant="caption" color={C.textDim} style={{ fontSize: 12, fontWeight: '600' }}>{label}</Txt>
      </Row>
      <Txt variant="num" style={{ fontSize: 17 }}>{value}</Txt>
      {note ? <Txt style={{ fontSize: 11, fontWeight: '700' }} color={noteColor}>{note}</Txt> : null}
    </View>
  );
}

function Macro({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  const left = Math.round(goal - value);
  return (
    <View style={{ flex: 1, gap: 7 }}>
      <Row gap={6}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />
        <Txt variant="caption" color={C.textDim} style={{ fontWeight: '700', fontSize: 12 }}>{label}</Txt>
      </Row>
      <Txt variant="num">
        {Math.round(value)}
        <Txt variant="caption" color={C.textFaint} style={{ fontWeight: '600' }}>{` / ${goal}g`}</Txt>
      </Txt>
      <Bar progress={goal ? value / goal : 0} color={left < 0 ? C.danger : color} height={6} />
      <Txt style={{ fontSize: 11, fontWeight: '600' }} color={left < 0 ? C.danger : C.textFaint}>
        {left >= 0 ? `${left}g left` : `${-left}g over`}
      </Txt>
    </View>
  );
}

/** A tappable summary of another tab, so the first screen answers "how is today going?" at a glance. */
function Glance({ title, value, detail, color, progress, icon, onPress }: {
  title: string; value: string; detail: string; color: string; progress?: number; icon?: IconName; onPress: () => void;
}) {
  return (
    <Card tone={color} onPress={() => (tap(), onPress())} style={{ flex: 1, gap: Space.md, padding: Space.lg }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt variant="kicker" color={color}>{title}</Txt>
        <Icon name="chevronRight" size={12} color={C.textFaint} />
      </Row>
      <Row gap={Space.md}>
        {progress !== undefined ? (
          <Ring size={46} stroke={5} progress={progress} color={color} glow>
            <Txt style={{ fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{`${Math.round(progress * 100)}%`}</Txt>
          </Ring>
        ) : (
          <IconTile icon={icon ?? 'run'} color={color} size={46} />
        )}
        <View style={{ flex: 1, gap: 1 }}>
          <Txt numberOfLines={1} style={{ fontWeight: '800' }}>{value}</Txt>
          <Txt variant="caption" color={C.textDim} numberOfLines={1} style={{ fontSize: 12 }}>{detail}</Txt>
        </View>
      </Row>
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
  const { data: exercises = [] } = useExercises();
  const { data: known = [] } = useRecentFoods();
  const { habits, logs: habitLogs } = useHabitData();
  const actions = useMealActions();

  const eaten = meals.reduce((s, m) => s + m.calories, 0);
  const burned = budgets.burnedOn(date);
  // Yesterday's leftovers (or overshoot, past a 200 kcal grace) carry into today's goal; exercise stays out of it.
  const carried = budgets.carriedOn(date);
  const goal = budgets.goalOn(date);
  // Burned calories don't add to what you can eat: the goal is the cap.
  const budget = goal;
  const left = budget - eaten;
  const over = isOverBudget(eaten, budget);
  const macro = (k: 'protein' | 'carbs' | 'fat') => meals.reduce((s, m) => s + m[k], 0);

  // Habits and training, summarised for the day in view.
  const habitDay = useMemo(() => {
    const maps = new Map(habits.map((h) => [h.id, logsByDate(h.id, habitLogs)]));
    return dayProgress(habits, maps, date);
  }, [habits, habitLogs, date]);
  const weekStart = addDays(today, -fromDateKey(today).getDay());
  // A day's strength exercises are one session and its cardio another (see sessions.ts).
  const sessionsThisWeek = countSessions(workouts.filter((w) => w.log_date >= weekStart), exercises);
  const sessionsOnDay = countSessions(workouts.filter((w) => w.log_date === date), exercises);

  // Your regulars for the meal you're most likely logging now, minus what's already on the day.
  const nowType: MealType = date === today ? mealTypeNow() : 'snack';
  const usuals = useMemo(() => {
    const have = new Set(meals.map((m) => m.name.trim().toLowerCase()));
    const fresh = known.filter((k) => !have.has(k.meal.name.trim().toLowerCase()));
    const fits = fresh.filter((k) => k.usual === nowType).sort((a, b) => b.times - a.times);
    const rest = fresh.filter((k) => k.usual !== nowType && k.times > 1).sort((a, b) => b.times - a.times);
    return (date === today ? [...fits, ...rest] : [...fresh].sort((a, b) => b.times - a.times)).slice(0, 8);
  }, [known, meals, nowType, date, today]);

  const mealOf = (t: MealType) => MEAL_TYPES.find((m) => m.type === t)!;
  const initial = (profile.display_name?.trim() || '?')[0].toUpperCase();
  const dateLine = fromDateKey(today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Screen
      tabs
      tint={C.accent}
      // The web tab bar carries the "+"; native tab bars can't, so the button floats here instead.
      floating={
        Platform.OS === 'web' ? undefined : (
          <Pressable
            accessibilityLabel="Quick add"
            onPress={() => (tap(), openQuickAdd())}
            style={({ pressed }) => [
              { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
              heatGradient(140),
              glowShadow(C.accent, 18, 0.6),
              pressFx(pressed, 0.92),
            ]}>
            <Icon name="plus" size={26} color={C.ink} />
          </Pressable>
        )
      }>
      {/* header: the date, a greeting, your streak and the way to your profile */}
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginTop: Space.xs }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Row gap={Space.sm}>
            <View style={[{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.accent }, glowShadow(C.accent, 6, 0.9)]} />
            <Txt variant="kicker" color={C.accent}>{dateLine}</Txt>
          </Row>
          <Txt variant="display">Today</Txt>
          <Txt variant="caption" color={C.textDim}>{greeting(profile.display_name)}</Txt>
        </View>
        <Row gap={Space.sm} style={{ marginTop: 2 }}>
          <View
            accessibilityLabel={`${logStreak.current} day logging streak, best ${logStreak.best}`}
            style={[
              { flexDirection: 'row', alignItems: 'center', gap: 5, height: 40, paddingHorizontal: Space.md, borderRadius: 20, borderWidth: 1, borderColor: logStreak.current ? C.accent + '59' : C.line },
              logStreak.current ? gradient(`linear-gradient(140deg, ${C.accent}40 0%, ${C.accent}12 100%)`) : { backgroundColor: C.glass },
            ]}>
            <Icon name="flame" size={16} color={logStreak.current ? C.accent : C.textFaint} />
            <Txt variant="num" style={{ fontSize: 14 }} color={logStreak.current ? C.text : C.textDim}>{logStreak.current}</Txt>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Your profile and settings"
            onPress={() => (tap(), router.push('/me'))}
            style={({ pressed }) => [
              { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.lineStrong, backgroundColor: C.glassHigh },
              pressFx(pressed, 0.9),
            ]}>
            {initial === '?' ? <Icon name="person" size={18} color={C.textDim} /> : <Txt variant="num" style={{ fontSize: 14 }}>{initial}</Txt>}
          </Pressable>
        </Row>
      </Row>

      <WeekStrip
        date={date}
        today={today}
        onChange={pick}
        color={C.accent}
        mark={(d) => {
          const had = d === date ? eaten : dailyEaten?.get(d) ?? 0;
          const cap = budgets.budgetOn(d);
          return { progress: cap ? had / cap : 0, color: isOverBudget(had, cap) ? C.danger : C.accent };
        }}
      />

      <Rise>
        <Card tone={over ? C.danger : C.accent} style={{ alignItems: 'center', gap: Space.lg, paddingTop: Space.md, overflow: 'hidden' }}>
          <Dial progress={budget ? eaten / budget : 0} over={over} left={left} budget={budget} isToday={date === today} />
          <Divider style={{ alignSelf: 'stretch' }} />
          <Row style={{ alignSelf: 'stretch', alignItems: 'flex-start' }} gap={0}>
            <DialStat icon="food" color={C.accent} label="Eaten" value={fmt(eaten)} />
            <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: C.line }} />
            <DialStat icon="run" color={C.burn} label="Burned" value={fmt(burned)} />
            <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: C.line }} />
            <DialStat
              icon="target"
              color={C.carbs}
              label="Goal"
              value={fmt(goal)}
              note={carried ? `${carried > 0 ? '+' : '−'}${fmt(Math.abs(carried))} carried` : undefined}
              noteColor={carried > 0 ? C.accent : C.danger}
            />
          </Row>
        </Card>
      </Rise>

      <Rise delay={50}>
        <Card>
          <Row gap={Space.lg} style={{ alignItems: 'flex-start' }}>
            <Macro label="Protein" value={macro('protein')} goal={profile.protein_goal} color={C.protein} />
            <Macro label="Carbs" value={macro('carbs')} goal={profile.carbs_goal} color={C.carbs} />
            <Macro label="Fat" value={macro('fat')} goal={profile.fat_goal} color={C.fat} />
          </Row>
        </Card>
      </Rise>

      <Rise delay={100}>
        <Row gap={Space.md}>
          <Glance
            title="Habits"
            color={C.habit}
            progress={habitDay.total ? habitDay.credit / habitDay.total : 0}
            value={habitDay.total ? `${habitDay.done} of ${habitDay.total}` : 'None set'}
            detail={habitDay.total && habitDay.done === habitDay.total ? 'Perfect day' : habitDay.total ? `${habitDay.total - habitDay.done} to go` : 'Add your first'}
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
        <Rise delay={150} style={{ gap: Space.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt variant="kicker" color={C.textDim}>Your usuals</Txt>
            <Txt variant="caption" color={C.textFaint} style={{ fontSize: 12 }}>one tap to log</Txt>
          </Row>
          {/* Bleeds to the screen edges so the row scrolls under them instead of being clipped by the page padding. */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -Gutter }}
            contentContainerStyle={{ gap: Space.sm, paddingHorizontal: Gutter }}>
            {usuals.map(({ meal, usual: type }) => {
              const kind = mealOf(type);
              return (
                <Pressable
                  key={meal.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Log ${meal.name} to ${kind.label}`}
                  disabled={actions.logging}
                  onPress={() => (tap(), actions.log([relog(meal, { log_date: date, meal_type: type })], `Logged ${meal.name} to ${kind.label.toLowerCase()}`))}
                  style={({ pressed }) => [
                    {
                      flexDirection: 'row', alignItems: 'center', gap: Space.sm + 2, backgroundColor: C.glass, borderRadius: 18,
                      borderWidth: 1, borderColor: C.line, padding: Space.sm, paddingRight: Space.md + 2, maxWidth: 250,
                    },
                    pressFx(pressed, 0.95),
                  ]}>
                  <IconTile icon={kind.icon} color={kind.color} size={34} />
                  <View style={{ flexShrink: 1 }}>
                    <Txt variant="caption" numberOfLines={1} style={{ fontWeight: '700' }}>{meal.name}</Txt>
                    <Txt style={{ fontSize: 11, fontWeight: '600', fontVariant: ['tabular-nums'] }} color={C.textDim}>{`${fmt(meal.calories)} kcal`}</Txt>
                  </View>
                  <Icon name="plus" size={15} color={C.accent} />
                </Pressable>
              );
            })}
          </ScrollView>
        </Rise>
      ) : null}

      {MEAL_TYPES.map(({ type, label: name, icon, color }, i) => {
        const items = meals.filter((m) => m.meal_type === type);
        const kcal = items.reduce((s, m) => s + m.calories, 0);
        const again: Meal[] = items.length === 0 && !mealsPending ? before.filter((m) => m.meal_type === type) : [];
        return (
          <Rise key={type} delay={200 + i * 40}>
            <Card style={{ gap: Space.md, paddingBottom: items.length ? Space.sm : undefined }}>
              <Row gap={Space.md}>
                <IconTile icon={icon} color={color} />
                <View style={{ flex: 1, gap: 1 }}>
                  <Txt variant="heading">{name}</Txt>
                  <Txt variant="caption" color={C.textDim} style={{ fontSize: 12, fontVariant: ['tabular-nums'] }}>
                    {items.length ? `${fmt(kcal)} kcal · ${items.length} item${items.length === 1 ? '' : 's'}` : 'Nothing logged'}
                  </Txt>
                </View>
                <IconButton icon="plus" label={`Add to ${name}`} size={36} color={C.accent} onPress={() => router.push({ pathname: '/add-meal', params: { date, type } })} />
              </Row>
              {items.length ? <View>{items.map((m) => <MealRow key={m.id} meal={m} />)}</View> : null}
              {again.length ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={actions.logging}
                  onPress={() =>
                    (tap(), actions.log(again.map((m) => relog(m, { log_date: date, meal_type: type })), `Repeated ${name.toLowerCase()} from the day before`))
                  }
                  style={({ pressed }) => [
                    {
                      flexDirection: 'row', alignItems: 'center', gap: Space.sm, paddingVertical: Space.sm + 2, paddingHorizontal: Space.md,
                      borderRadius: Radius.sm, borderWidth: 1, borderStyle: 'dashed', borderColor: C.lineStrong,
                    },
                    pressFx(pressed),
                  ]}>
                  <Icon name="repeat" size={15} color={C.textDim} />
                  <Txt variant="caption" color={C.textDim} numberOfLines={1} style={{ flex: 1 }}>
                    {`Same as ${date === today ? 'yesterday' : 'the day before'}: ${again[0].name}${again.length > 1 ? ` +${again.length - 1} more` : ''}`}
                  </Txt>
                  <Txt variant="caption" color={C.text} style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{`${fmt(again.reduce((s, m) => s + m.calories, 0))} kcal`}</Txt>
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
