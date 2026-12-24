import { View } from 'react-native';

import { dialog } from '@/components/dialog';
import { C, Space } from '@/constants/theme';
import { useDeletePause, useEndPause } from '@/lib/data';
import { prettyDay, todayKey } from '@/lib/dates';
import type { Habit, HabitPause } from '@/lib/types';
import { sound } from '@/lib/sound';

import { Button, Card, Row, Txt } from './ui';

/** "Today", "Tue, Dec 22", "Today → Fri, Nov 7", "From tomorrow · until you resume", … */
export function pauseSpan(p: HabitPause) {
  const today = todayKey();
  if (p.end_date === p.start_date) return prettyDay(p.start_date);
  if (p.end_date && p.end_date < today) return `${prettyDay(p.start_date)} → ${prettyDay(p.end_date)}`;
  const from = p.start_date <= today ? (p.start_date === today ? 'Today' : `Since ${prettyDay(p.start_date)}`) : `From ${prettyDay(p.start_date)}`;
  return p.end_date ? `${from} → ${prettyDay(p.end_date)}` : `${from} · until you resume`;
}

export function pauseTarget(p: HabitPause, habits: Habit[]) {
  if (p.habit_id === null) return 'All habits';
  const h = habits.find((x) => x.id === p.habit_id);
  return h ? `${h.emoji} ${h.name}` : 'A deleted habit';
}

/** Running, upcoming, or past pauses for the viewed day, each with its reason and a Resume/Remove button. */
export function PauseBanner({ pauses, habits }: { pauses: HabitPause[]; habits: Habit[] }) {
  const end = useEndPause();
  const remove = useDeletePause();
  if (pauses.length === 0) return null;
  const today = todayKey();
  return (
    <Card style={{ gap: Space.md, borderWidth: 1, borderColor: C.carbs + '55' }}>
      <Txt variant="caption" color={C.carbs} style={{ fontWeight: '800', letterSpacing: 2 }}>⏸  PAUSED</Txt>
      {pauses.map((p) => {
        const past = p.end_date !== null && p.end_date < today;
        return (
          <Row key={p.id} gap={Space.md}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt style={{ fontWeight: '700' }} numberOfLines={1}>{pauseTarget(p, habits)}</Txt>
              <Txt variant="caption" color={C.text}>{`“${p.reason}”`}</Txt>
              <Txt variant="caption" color={C.textDim}>{pauseSpan(p)}</Txt>
            </View>
            <Button
              title={past ? 'Remove' : 'Resume'}
              variant="secondary"
              onPress={() =>
                past
                  ? dialog('Remove pause?', `${pauseTarget(p, habits)} will count again for ${pauseSpan(p)}.`, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Remove', style: 'destructive', onPress: () => remove.mutate(p.id, { onSuccess: sound.undo }) },
                    ])
                  : dialog('Resume now?', `${pauseTarget(p, habits)} count again from today.`, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Resume', onPress: () => end.mutate(p, { onSuccess: sound.success }) },
                    ])
              }
            />
          </Row>
        );
      })}
    </Card>
  );
}
