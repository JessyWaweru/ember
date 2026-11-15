import { Pressable, View } from 'react-native';

import { C, Space } from '@/constants/theme';
import { addDays, fromDateKey, prettyDay, WEEKDAY_LETTERS, weekday } from '@/lib/dates';

import { pressFx } from './motion';
import { Icon, Ring, Row, tap, Txt } from './ui';

export type DayMark = { progress: number; color?: string };

/**
 * Seven days as rings you can tap, with arrows to page back through earlier weeks.
 * Each ring shows how that day went (`mark`), so the strip doubles as a week-at-a-glance.
 */
export function WeekStrip({ date, today, onChange, mark, color }: {
  date: string;
  today: string;
  onChange: (d: string) => void;
  mark: (d: string) => DayMark;
  color: string;
}) {
  // The strip shows the week (counted back from today) that holds the picked day, so the arrows just move the day.
  const page = Math.max(0, Math.floor(daysBetween(date, today) / 7));
  const end = addDays(today, -7 * page);
  const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));

  const go = (weeks: number) => {
    tap();
    const moved = addDays(date, -7 * weeks);
    onChange(moved > today ? today : moved);
  };

  return (
    <View style={{ gap: Space.sm }}>
      <Row gap={2} style={{ justifyContent: 'space-between' }}>
        <Arrow icon="chevronLeft" onPress={() => go(1)} />
        {days.map((d) => {
          const active = d === date;
          const m = mark(d);
          return (
            <Pressable
              key={d}
              onPress={() => (tap(), onChange(d))}
              hitSlop={4}
              style={({ pressed }) => [{ alignItems: 'center', gap: 4 }, pressFx(pressed, 0.92)]}>
              <Txt variant="caption" color={active ? C.text : d === today ? color : C.textDim} style={{ fontWeight: '700', fontSize: 11 }}>
                {WEEKDAY_LETTERS[weekday(d)]}
              </Txt>
              <View style={{ borderRadius: 20, backgroundColor: active ? C.cardHigh : 'transparent' }}>
                <Ring size={38} stroke={3.5} progress={m.progress} color={m.color ?? color} track={active ? C.border : C.cardHigh}>
                  <Txt variant="caption" style={{ fontWeight: active ? '800' : '500', fontVariant: ['tabular-nums'] }} color={active ? C.text : C.textDim}>
                    {String(fromDateKey(d).getDate())}
                  </Txt>
                </Ring>
              </View>
            </Pressable>
          );
        })}
        <Arrow icon="chevronRight" onPress={() => go(-1)} disabled={page === 0} />
      </Row>
      {/* Only when you've stepped away from today: says which day you're on and offers the way back. */}
      {date !== today ? (
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt variant="heading">{prettyDay(date)}</Txt>
          <Txt variant="caption" color={color} style={{ fontWeight: '700' }} onPress={() => (tap(), onChange(today))}>
            Back to today
          </Txt>
        </Row>
      ) : null}
    </View>
  );
}

const daysBetween = (a: string, b: string) => Math.round((fromDateKey(b).getTime() - fromDateKey(a).getTime()) / 86_400_000);

function Arrow({ icon, onPress, disabled }: { icon: 'chevronLeft' | 'chevronRight'; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      hitSlop={10}
      style={({ pressed }) => [{ width: 22, height: 38, marginTop: 18, alignItems: 'center', justifyContent: 'center' }, pressFx(pressed && !disabled, 0.85)]}>
      <Icon name={icon} size={14} color={disabled ? C.border : C.textDim} />
    </Pressable>
  );
}
