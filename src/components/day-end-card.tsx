import { useState } from 'react';
import { View } from 'react-native';

import { C, Space } from '@/constants/theme';
import { useDayEnd } from '@/lib/auth';
import { dayEndLabel } from '@/lib/dates';
import { sound } from '@/lib/sound';

import { dialog } from './dialog';
import { Card, Chip, Row, Txt } from './ui';

const DAY_ENDS = [0, 60, 120, 180, 240, 300, 360];

/** When your day rolls over. Up late? With 3 AM, food, workouts and habits at 1 AM still count for the day before. */
export function DayEndCard() {
  const [dayEnd, save] = useDayEnd();
  const [saving, setSaving] = useState(false);
  const pick = async (m: number) => {
    if (m === dayEnd || saving) return;
    setSaving(true);
    try {
      await save(m);
      sound.success();
    } catch (e) {
      dialog('Couldn’t save', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Card style={{ gap: Space.md }}>
      <View style={{ gap: 2 }}>
        <Txt style={{ fontWeight: '700' }}>Day ends at</Txt>
        <Txt variant="caption" color={C.textDim}>
          {dayEnd
            ? `Until ${dayEndLabel(dayEnd)}, food, workouts, weigh-ins and habits still count for the day before.`
            : 'Your day ends at midnight. Pick a later time if you’re often up past it.'}
        </Txt>
      </View>
      <Row gap={Space.sm} style={{ flexWrap: 'wrap' }}>
        {DAY_ENDS.map((m) => (
          <Chip key={m} label={dayEndLabel(m)} active={m === dayEnd} color={C.habit} onPress={() => pick(m)} />
        ))}
      </Row>
    </Card>
  );
}
