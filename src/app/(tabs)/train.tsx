import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { pressFx, Rise } from '@/components/motion';
import { RankBadge } from '@/components/rank-badge';
import { Bar, Button, Card, Divider, fmt, Icon, IconTile, PageHeader, Row, Screen, SectionHeader, Txt, type IconName } from '@/components/ui';
import { C, glowShadow, Space } from '@/constants/theme';
import { STARTER_EXERCISES } from '@/lib/catalog';
import { useCreateExercise, useExercises } from '@/lib/data';
import { addDays, fromDateKey, prettyDay, WEEKDAY_LETTERS } from '@/lib/dates';
import { groupSessions, SESSION_NAME, type Session } from '@/lib/sessions';
import { overallRank } from '@/lib/tiers';
import type { Exercise, ExerciseKind } from '@/lib/types';
import { useRankedExercises } from '@/lib/use-ranks';
import { useToday } from '@/lib/use-today';
import { describeWorkout } from '@/lib/workout-format';

const KIND_ICON: Record<ExerciseKind, IconName> = { strength: 'dumbbell', bodyweight: 'bolt', cardio: 'run' };

/** Creates your routine's exercises the first time you open Train. */
function useSeedStarterExercises() {
  const { data: exercises } = useExercises();
  const create = useCreateExercise();
  const seeded = useRef(false);
  useEffect(() => {
    if (!exercises || exercises.length > 0 || seeded.current) return;
    seeded.current = true;
    STARTER_EXERCISES.forEach((ex) => create.mutate(ex));
  }, [exercises, create]);
}

export default function Train() {
  useSeedStarterExercises();
  const { ranked, workouts } = useRankedExercises();
  const today = useToday();
  const weekStart = addDays(today, -fromDateKey(today).getDay());
  const week = workouts.filter((w) => w.log_date >= weekStart);
  const trainedDays = new Set(week.map((w) => w.log_date));
  const weekBurn = week.reduce((s, w) => s + w.calories_burned, 0);
  const exercises = ranked.map((r) => r.exercise);
  // Everything of one type on a day is one session: strength + bodyweight together, cardio together.
  const sessions = groupSessions(workouts, exercises);
  const weekSessions = sessions.filter((s) => s.date >= weekStart).length;
  const trained = ranked.filter((r) => r.logs.length > 0);
  const overall = overallRank(trained.map((r) => r.rank));
  const nameOf = new Map(ranked.map((r) => [r.exercise.id, r.exercise]));

  // Most-trained first, so your routine floats to the top.
  const sorted = [...ranked].sort((a, b) => b.logs.length - a.logs.length || a.exercise.name.localeCompare(b.exercise.name));
  const recent = sessions.slice(0, 8);

  return (
    <Screen tabs tint={C.burn}>
      <PageHeader kicker="Rank up" title="Train" tagline="Log the work. Climb the ladder." color={C.burn} />

      <Rise>
        <Card tone={overall.tier.color} style={{ gap: Space.lg, overflow: 'hidden' }}>
          <Row gap={Space.xl}>
            <RankBadge tier={overall.tier} size={92} />
            <View style={{ flex: 1, gap: 4 }}>
              <Txt variant="kicker" color={overall.tier.color}>Athlete rank</Txt>
              <Txt variant="title" style={{ fontSize: 24, lineHeight: 30 }}>{overall.title}</Txt>
              <Txt variant="caption" color={C.textDim}>
                {trained.length ? `Across ${trained.length} ranked exercise${trained.length === 1 ? '' : 's'}` : 'Log a session to get ranked'}
              </Txt>
            </View>
          </Row>
          <Divider />
          {/* This week, Sunday to Saturday: a lit dot for each day you trained. */}
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={7}>
              {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((d, i) => {
                const lit = trainedDays.has(d);
                return (
                  <View key={d} style={{ alignItems: 'center', gap: 5 }}>
                    <View
                      style={[
                        {
                          width: 22, height: 22, borderRadius: 11,
                          backgroundColor: lit ? C.burn : 'transparent',
                          borderWidth: lit ? 0 : 1.5,
                          borderColor: d === today ? C.burn : C.lineStrong,
                          opacity: d > today ? 0.4 : 1,
                        },
                        lit && glowShadow(C.burn, 8, 0.7),
                      ]}
                    />
                    <Txt style={{ fontSize: 9.5, fontWeight: '700' }} color={d === today ? C.text : C.textFaint}>{WEEKDAY_LETTERS[i]}</Txt>
                  </View>
                );
              })}
            </Row>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <Txt variant="num">{`${weekSessions} session${weekSessions === 1 ? '' : 's'}`}</Txt>
              <Txt variant="caption" color={C.textDim} style={{ fontSize: 12 }}>{`${fmt(weekBurn)} kcal this week`}</Txt>
            </View>
          </Row>
        </Card>
      </Rise>

      <Button title="Log workout" color={C.burn} onPress={() => router.push('/log-workout')} />

      <SectionHeader title="Your ranks" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: Space.md }}>
        {sorted.map(({ exercise, rank, logs }, i) => (
          <Rise key={exercise.id} delay={60 + i * 30} style={{ width: '48.3%' }}>
            <Card
              tone={logs.length ? rank.tier.color : undefined}
              onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: exercise.id } })}
              style={{ gap: Space.sm, alignItems: 'center', padding: Space.lg, opacity: logs.length ? 1 : 0.75 }}>
              <RankBadge tier={rank.tier} division={logs.length ? rank.division : null} size={56} />
              <Txt numberOfLines={2} style={{ fontWeight: '800', marginTop: Space.xs, textAlign: 'center', minHeight: 40 }}>{exercise.name}</Txt>
              <Txt variant="kicker" color={logs.length ? rank.tier.color : C.textFaint} style={{ fontSize: 9.5 }}>
                {logs.length ? rank.title : 'Unranked'}
              </Txt>
              <View style={{ alignSelf: 'stretch' }}>
                <Bar progress={logs.length ? rank.progress : 0} color={rank.tier.color} height={5} />
              </View>
              <Txt variant="caption" color={C.textDim} style={{ fontSize: 11.5, fontVariant: ['tabular-nums'] }}>
                {logs.length ? (rank.next ? `${rank.current} → ${rank.next}` : rank.current) : 'Log it to get ranked'}
              </Txt>
            </Card>
          </Rise>
        ))}
      </View>

      <SectionHeader title="Recent sessions" />
      {recent.length === 0 ? <Txt color={C.textDim}>Nothing logged yet — your first session gets you ranked.</Txt> : null}
      {recent.length ? (
        <Card style={{ paddingVertical: Space.xs }}>
          {recent.map((session, i) => (
            <SessionRow key={session.key} session={session} nameOf={nameOf} first={i === 0} />
          ))}
        </Card>
      ) : null}
      {recent.length ? <Txt variant="caption" color={C.textFaint}>Strength and bodyweight exercises on the same day make one session, cardio another. Tap a session to see its exercises.</Txt> : null}
    </Screen>
  );
}

const SESSION_ICON: Record<Session['type'], IconName> = { strength: 'dumbbell', cardio: 'run' };

/** One session: its exercises in a line, total burn. Tap to open its exercises; tap one of those to edit it. */
function SessionRow({ session, nameOf, first }: { session: Session; nameOf: Map<string, Exercise>; first: boolean }) {
  const [open, setOpen] = useState(false);
  // Oldest first inside a session, so it reads in the order you did them.
  const logs = [...session.logs].reverse();
  const names = [...new Set(logs.map((w) => nameOf.get(w.exercise_id)?.name ?? 'Exercise'))];
  const edit = (id: string) => router.push({ pathname: '/log-workout', params: { id } });
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: C.line }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => (logs.length === 1 ? edit(logs[0].id) : setOpen((o) => !o))}
        style={({ pressed }) => pressFx(pressed, 0.99)}>
        <Row gap={Space.md} style={{ paddingVertical: Space.md }}>
          <IconTile icon={SESSION_ICON[session.type]} color={C.burn} size={38} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt numberOfLines={1} style={{ fontWeight: '700' }}>{SESSION_NAME[session.type]}</Txt>
            <Txt variant="caption" color={C.textDim} numberOfLines={open ? undefined : 1} style={{ fontSize: 12 }}>
              {`${prettyDay(session.date)} · ${names.join(', ')}`}
            </Txt>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Txt variant="num" color={C.burn} style={{ fontSize: 14 }}>{fmt(session.burned)}</Txt>
            <Txt style={{ fontSize: 10.5, fontWeight: '600' }} color={C.textFaint}>kcal</Txt>
          </View>
        </Row>
      </Pressable>
      {open
        ? logs.map((w) => {
            const ex = nameOf.get(w.exercise_id);
            return (
              <Pressable key={w.id} accessibilityRole="button" onPress={() => edit(w.id)} style={({ pressed }) => pressFx(pressed, 0.99)}>
                <Row gap={Space.md} style={{ paddingVertical: Space.sm, paddingLeft: 38 + Space.md }}>
                  <Icon name={ex ? KIND_ICON[ex.kind] : 'run'} size={16} color={C.textDim} />
                  <View style={{ flex: 1, gap: 1 }}>
                    <Txt numberOfLines={1} style={{ fontWeight: '600', fontSize: 14 }}>{ex?.name ?? 'Exercise'}</Txt>
                    <Txt variant="caption" color={C.textDim} numberOfLines={1} style={{ fontSize: 12 }}>
                      {ex ? describeWorkout(ex.kind, w) : ''}
                    </Txt>
                  </View>
                  <Txt variant="caption" color={C.textFaint} style={{ fontSize: 12, fontVariant: ['tabular-nums'] }}>{`${fmt(w.calories_burned)} kcal`}</Txt>
                  <Icon name="chevronRight" size={16} color={C.textFaint} />
                </Row>
              </Pressable>
            );
          })
        : null}
      {open ? <View style={{ height: Space.sm }} /> : null}
    </View>
  );
}
