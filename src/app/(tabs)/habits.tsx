import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { dialog } from '@/components/dialog';
import { HabitCard } from '@/components/habit-card';
import { Rise } from '@/components/motion';
import { PauseBanner } from '@/components/pause-banner';
import { Button, Card, Empty, Icon, IconButton, PageHeader, Ring, Row, Screen, Txt } from '@/components/ui';
import { WeekStrip } from '@/components/week-strip';
import { C, Space } from '@/constants/theme';
import { useDayEnd } from '@/lib/auth';
import { dayEndLabel, prettyDay } from '@/lib/dates';
import { currentPauses, dayCredit, dayStatus, isScheduled, logsByDate, pausesOn, perfectDayStreak, SECTIONS } from '@/lib/habits';
import { useHabitData } from '@/lib/use-habit-data';
import { useToday } from '@/lib/use-today';

export default function Habits() {
  const today = useToday();
  const [dayEnd] = useDayEnd();
  // null = "follow today", so the screen moves on to the new day by itself after midnight.
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked ?? today;
  const { habits, logs, pauses, pausesReady, isPending } = useHabitData();

  const maps = useMemo(() => new Map(habits.map((h) => [h.id, logsByDate(h.id, logs)])), [habits, logs]);
  const perfect = useMemo(() => perfectDayStreak(habits, logs), [habits, logs]);

  /** Share of the day's habits done; a habit part-way to its count (1 of 2) adds part of one. */
  const progressOn = (d: string) => {
    const credits = habits
      .map((h) => {
        const log = maps.get(h.id)?.get(d);
        const s = dayStatus(h, log, d);
        return s === 'off' || s === 'skipped' ? null : dayCredit(h, log, s, d);
      })
      .filter((c): c is number => c !== null);
    return credits.length ? credits.reduce((a, b) => a + b, 0) / credits.length : 0;
  };

  const todays = habits
    .map((h) => ({ h, s: dayStatus(h, maps.get(h.id)?.get(date), date) }))
    .filter(({ h, s }) => s !== 'off' || isScheduled(h, date));
  const doneCount = todays.filter((x) => x.s === 'done').length;
  const countable = todays.filter((x) => x.s !== 'skipped').length;
  const perfectDay = countable > 0 && doneCount === countable;
  const dayPct = countable
    ? todays.filter((x) => x.s !== 'skipped').reduce((sum, { h, s }) => sum + dayCredit(h, maps.get(h.id)?.get(date), s, date), 0) / countable
    : 0;

  return (
    <Screen tabs tint={C.habit}>
      <PageHeader
        kicker="Build · break"
        title="Habits"
        tagline={perfect > 0 ? `${perfect} perfect day${perfect === 1 ? '' : 's'} in a row. Keep it lit.` : 'Small wins, stacked daily.'}
        color={C.habit}
        right={
          <>
            <IconButton icon="chart" label="Habit stats" onPress={() => router.push('/habits-stats')} />
            <IconButton icon="list" label="Manage habits" onPress={() => router.push('/habits-manage')} />
            <IconButton icon="plus" label="New habit" bg={C.habit} color={C.ink} onPress={() => router.push('/habit-edit')} />
          </>
        }
      />

      <PauseBanner pauses={date === today ? currentPauses(pauses) : pausesOn(pauses, date)} habits={habits} />

      <WeekStrip date={date} today={today} onChange={(d) => setPicked(d === today ? null : d)} color={C.habit} mark={(d) => ({ progress: progressOn(d) })} />

      {habits.length > 0 && countable > 0 ? (
        <Rise>
          <Card tone={C.habit} style={{ flexDirection: 'row', alignItems: 'center', gap: Space.xl, paddingVertical: Space.xl }}>
            <Ring size={92} stroke={10} progress={dayPct} color={C.habit} colors={['#D8C8FF', C.habit, '#7C5CF0']} glow tip>
              <Txt variant="num" style={{ fontSize: 19 }}>{`${Math.round(dayPct * 100)}%`}</Txt>
            </Ring>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt variant="kicker" color={C.habit}>{prettyDay(date)}</Txt>
              <Txt variant="title" style={{ fontSize: 20 }}>{perfectDay ? 'Perfect day' : `${doneCount} of ${countable} done`}</Txt>
              <Txt variant="caption" color={C.textDim}>
                {perfectDay
                  ? perfect > 1 ? `${perfect} perfect days in a row.` : 'Every habit done. That’s how streaks start.'
                  : `${countable - doneCount} to go${perfect > 0 ? ` to keep ${perfect} perfect day${perfect === 1 ? '' : 's'} alive` : ''}.`}
              </Txt>
            </View>
          </Card>
        </Rise>
      ) : null}

      {!isPending && habits.length === 0 ? (
        <>
          <Empty icon="✨" title="Build your first habit" body="Small daily wins add up. Start with one or two — you can always add more." />
          <Button title="Add a habit" color={C.habit} onPress={() => router.push('/habit-edit')} />
        </>
      ) : null}

      {SECTIONS.map((sec) => {
        const items = todays
          .filter(({ h }) => h.section === sec.value)
          // Completed habits sink to the bottom, like GRIT.
          .sort((a, b) => Number(a.s === 'done') - Number(b.s === 'done') || a.h.sort_order - b.h.sort_order);
        if (items.length === 0) return null;
        return (
          <View key={sec.value} style={{ gap: Space.sm }}>
            <Row gap={6} style={{ marginTop: Space.xs }}>
              <Icon name={sec.value} size={14} color={C.textDim} />
              <Txt variant="kicker" color={C.textDim}>{sec.label}</Txt>
            </Row>
            {items.map(({ h }) => <HabitCard key={h.id} habit={h} logs={maps.get(h.id)!} date={date} />)}
          </View>
        );
      })}

      {habits.length > 0 && todays.length === 0 ? <Txt color={C.textDim}>Nothing scheduled for this day. Rest up.</Txt> : null}
      {habits.length > 0 ? (
        <>
          <Button
            title={date === today ? 'Take a rest day / pause habits' : `Pause habits for ${prettyDay(date)}`}
            variant="secondary"
            onPress={() =>
              pausesReady
                ? router.push({ pathname: '/habit-pause', params: { date } })
                : dialog('One-time setup needed', 'Run supabase/updates/001-habit-auto-and-pauses.sql in the Supabase SQL Editor, then try again.')
            }
          />
          <Txt variant="caption" color={C.textFaint} style={{ textAlign: 'center' }}>
            Tap ✓ to complete · tap a card for stats · long-press to skip
            {dayEnd ? `\nYour day ends at ${dayEndLabel(dayEnd)}` : ''}
          </Txt>
        </>
      ) : null}
    </Screen>
  );
}
