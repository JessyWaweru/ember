import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { dialog } from '@/components/dialog';
import { C, glowShadow, gradient, Radius, Space } from '@/constants/theme';
import { useSetHabitLog } from '@/lib/data';
import { addDays, prettyDay, WEEKDAY_LETTERS, weekday } from '@/lib/dates';
import { autoLabel, dayStatus, habitStats, settingsOn, type DayStatus } from '@/lib/habits';
import { sound } from '@/lib/sound';
import type { Habit, HabitLog } from '@/lib/types';

import { pressFx } from './motion';
import { Icon, Ring, Row, tap, Txt } from './ui';

// Only completed days are filled; everything else (missed, slipped, skipped) is an empty outline.
export function statusColor(status: DayStatus, color: string) {
  return status === 'done' ? color : 'transparent';
}
export const isBlank = (status: DayStatus) => status !== 'done';

type SetLog = ReturnType<typeof useSetHabitLog>;

/**
 * Tapping the calorie habit on a day. Slips clear themselves once a later day is on budget, but you can also mark a
 * day clean yourself (your own log beats the automatic one) and hand it back to the automatic check later.
 */
export function calorieCapDialog(habit: Habit, log: HabitLog | undefined, status: DayStatus, date: string, setLog: SetLog) {
  const base = { habit_id: habit.id, log_date: date };
  const own = !!log && !log.id.startsWith('auto-');
  const day = prettyDay(date);
  const auto = { text: 'Back to automatic', onPress: () => (sound.undo(), setLog.mutate({ ...base, clear: true })) };
  if (own && log.status === 'done') {
    return dialog(habit.name, `You marked ${day} as clean.`, [{ text: 'Keep', style: 'cancel' }, auto]);
  }
  if (own && status === 'failed') {
    return dialog(habit.name, `You logged a slip on ${day}.`, [{ text: 'Keep', style: 'cancel' }, { ...auto, text: 'Undo slip' }]);
  }
  if (status === 'failed') {
    return dialog(
      habit.name,
      `Over budget on ${day}. This clears itself once a later day comes in on budget, or you can mark it clean now.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Mark as clean', onPress: () => (sound.complete(), setLog.mutate({ ...base, count: 1, status: 'done' })) },
      ]
    );
  }
  dialog(
    habit.name,
    log?.recovered
      ? `${day} went over budget, but a later day on budget made up for it.`
      : 'Tracked from your food log: a day more than 200 kcal over its budget (goal, adjusted by the day before) is a slip until a later day comes in on budget.'
  );
}

export function HabitCard({ habit, logs, date }: { habit: Habit; logs: Map<string, HabitLog>; date: string }) {
  const setLog = useSetHabitLog();
  const log = logs.get(date);
  const st = settingsOn(habit, date);
  const status = dayStatus(habit, log, date);
  const stats = habitStats(habit, logs);
  const count = log?.status === 'done' ? log.count : 0;
  const counted = st.kind === 'good' && st.target_count > 1;
  const base = { habit_id: habit.id, log_date: date };

  const pause = log?.pause;

  function press() {
    tap();
    if (pause) return dialog(`${habit.name} is paused`, `${pause.reason}. Paused days never break your streak.`);
    // Auto habits are ticked by what you log; a manual skip can still be undone.
    // Cardio can also be ticked off (and undone) manually without logging a workout.
    if (st.auto && status !== 'skipped') {
      if (st.auto === 'cardio') {
        if (status === 'done' && log?.id.startsWith('auto-')) {
          return dialog(habit.name, 'Ticked off automatically from your logged cardio workout.');
        }
      } else {
        return st.auto === 'calorie_cap'
          ? calorieCapDialog(habit, log, status, date, setLog)
          : dialog(habit.name, `Ticks itself off when you log ${st.auto === 'food_log' ? 'a meal' : 'a weights or bodyweight workout'}.`, [
              { text: 'Not now', style: 'cancel' },
              {
                text: st.auto === 'food_log' ? 'Log meal' : 'Log workout',
                onPress: () => router.push({ pathname: st.auto === 'food_log' ? '/add-meal' : '/log-workout', params: { date } }),
              },
            ]);
      }
    }
    if (status === 'skipped') {
      sound.undo();
      return setLog.mutate({ ...base, clear: true });
    }
    if (st.kind === 'bad') {
      if (status === 'failed') {
        sound.undo();
        return setLog.mutate({ ...base, clear: true });
      }
      return dialog(`Slipped on "${habit.name}"?`, 'This resets your streak.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Log slip', style: 'destructive', onPress: () => (sound.slip(), setLog.mutate({ ...base, count: 1, status: 'failed' })) },
      ]);
    }
    if (status === 'done') {
      sound.undo();
      return setLog.mutate({ ...base, clear: true });
    }
    // A counted habit chimes once it reaches its target; steps before that just tick.
    const next = counted ? count + 1 : 1;
    if (next >= st.target_count) sound.complete();
    else sound.tick();
    setLog.mutate({ ...base, count: next, status: 'done' });
  }

  function menu() {
    tap();
    if (pause) return press();
    dialog(habit.name, prettyDay(date), [
      status === 'skipped'
        ? { text: 'Unskip', onPress: () => setLog.mutate({ ...base, clear: true }) }
        : { text: 'Skip day', onPress: () => (sound.undo(), setLog.mutate({ ...base, count: 0, status: 'skipped' })) },
      ...(counted && count > 0
        ? [{ text: 'Minus one', onPress: () => setLog.mutate(count - 1 > 0 ? { ...base, count: count - 1, status: 'done' } : { ...base, clear: true }) }]
        : log ? [{ text: 'Reset day', style: 'destructive' as const, onPress: () => setLog.mutate({ ...base, clear: true }) }] : []),
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  const last7 = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));
  const done = status === 'done';

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/habit/[id]', params: { id: habit.id } })}
      onLongPress={menu}
      style={({ pressed }) => [
        // Every card wears its habit's colour: a wash from one corner, and an edge that brightens once it's done.
        { backgroundColor: C.glass, borderRadius: Radius.md, padding: Space.md + 2, borderWidth: 1, borderColor: habit.color + (done ? '99' : '3D') },
        gradient(`linear-gradient(140deg, ${habit.color}${done ? '38' : '24'} 0%, ${habit.color}0A 50%, rgba(255,255,255,0) 85%)`),
        pressFx(pressed, 0.985),
        { opacity: pressed ? 0.85 : status === 'skipped' ? (pause ? 0.8 : 0.6) : 1 },
      ]}>
      <Row gap={Space.md}>
        <View
          style={{
            width: 46, height: 46, borderRadius: 15, backgroundColor: habit.color + '26', borderWidth: 1, borderColor: habit.color + '40',
            alignItems: 'center', justifyContent: 'center',
          }}>
          <Txt style={{ fontSize: 22 }}>{habit.emoji}</Txt>
        </View>

        <View style={{ flex: 1, gap: 4 }}>
          <Txt numberOfLines={1} style={{ fontWeight: '700', textDecorationLine: done && st.kind === 'good' ? 'line-through' : 'none' }} color={done && st.kind === 'good' ? C.textDim : C.text}>
            {habit.name}
          </Txt>
          <Row gap={Space.sm} style={{ flexWrap: 'wrap', rowGap: 2 }}>
            {stats.current > 0 ? (
              <Row gap={3}>
                <Icon name="flame" size={13} color={C.accent} />
                <Txt variant="caption" color={C.accent} style={{ fontWeight: '800', fontVariant: ['tabular-nums'] }}>{stats.current}</Txt>
              </Row>
            ) : null}
            {counted ? <Txt variant="caption" color={C.textDim}>{`${count}/${st.target_count}`}</Txt> : null}
            {st.kind === 'bad' ? <Txt variant="caption" color={C.textDim}>{status === 'failed' ? 'Slipped' : 'Clean'}</Txt> : null}
            {status === 'skipped' && !pause ? <Txt variant="caption" color={C.textDim}>Skipped</Txt> : null}
            {st.auto && !pause ? (
              <Row gap={3}>
                <Icon name="bolt" size={12} color={C.textFaint} />
                <Txt variant="caption" color={C.textFaint} style={{ fontSize: 12 }}>{`Auto · ${autoLabel(st.auto).toLowerCase()}`}</Txt>
              </Row>
            ) : null}
          </Row>
          {pause ? (
            <Txt variant="caption" color={C.carbs} numberOfLines={1} style={{ fontWeight: '700' }}>{`⏸ Paused · ${pause.reason}`}</Txt>
          ) : null}
          <Row gap={3}>
            {last7.map((d) => {
              const s = dayStatus(habit, logs.get(d), d);
              return (
                <View key={d} style={{ alignItems: 'center', gap: 2 }}>
                  <View
                    style={{
                      width: 15, height: 15, borderRadius: 5, backgroundColor: statusColor(s, habit.color),
                      borderWidth: isBlank(s) ? 1 : 0, borderColor: habit.color + '59', opacity: s === 'off' ? 0.35 : 1,
                    }}
                  />
                  <Txt style={{ fontSize: 8, color: C.textFaint }}>{WEEKDAY_LETTERS[weekday(d)]}</Txt>
                </View>
              );
            })}
          </Row>
        </View>

        <Pressable onPress={press} onLongPress={menu} hitSlop={10} style={({ pressed }) => pressFx(pressed, 0.88)}>
          {counted && !done ? (
            <Ring size={48} stroke={5} progress={count / st.target_count} color={habit.color} glow>
              <Icon name="plus" size={18} color={habit.color} />
            </Ring>
          ) : (
            <View
              style={[
                {
                  width: 48, height: 48, borderRadius: 24,
                  backgroundColor: status === 'failed' ? C.danger : done ? habit.color : 'rgba(255,255,255,0.04)',
                  borderWidth: done || status === 'failed' ? 0 : 1.5,
                  borderColor: C.lineStrong,
                  alignItems: 'center', justifyContent: 'center',
                },
                // A finished habit's button glows in its own colour.
                done && !pause && glowShadow(habit.color, 10, 0.6),
              ]}>
              {pause ? (
                <Icon name="pause" size={18} color={C.carbs} />
              ) : st.kind === 'bad' ? (
                <Icon name={status === 'failed' ? 'close' : 'shield'} size={20} color={status === 'failed' ? '#fff' : C.ink} />
              ) : (
                <Icon name="check" size={21} color={done ? C.ink : C.textFaint} />
              )}
            </View>
          )}
        </Pressable>
      </Row>
    </Pressable>
  );
}
