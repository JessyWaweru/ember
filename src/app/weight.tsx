import { useState } from 'react';
import { View } from 'react-native';

import { dialog } from '@/components/dialog';
import { toast } from '@/components/toast';
import { Button, Card, Field, goBack, IconButton, Row, Screen, SheetHeader, Txt } from '@/components/ui';
import { C, Space } from '@/constants/theme';
import { useDeleteWeight, useLogWeight, useProfile, useWeights } from '@/lib/data';
import { addDays, prettyDay } from '@/lib/dates';
import { sound } from '@/lib/sound';
import type { WeightLog } from '@/lib/types';
import { useToday } from '@/lib/use-today';

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(Math.round(n * 10) / 10)}`;

export default function Weight() {
  const today = useToday();
  const profile = useProfile().data;
  const { data: weights = [] } = useWeights();
  const [date, setDate] = useState(today);
  const [kg, setKg] = useState(profile?.weight_kg ? String(profile.weight_kg) : '');
  const log = useLogWeight();
  const del = useDeleteWeight();

  const onDay = weights.find((w) => w.log_date === date);
  const recent = [...weights].sort((a, b) => b.log_date.localeCompare(a.log_date)).slice(0, 12);

  // Stepping to a day that already has a weigh-in loads it, ready to correct.
  function goTo(d: string) {
    if (d > today) return;
    setDate(d);
    const there = weights.find((w) => w.log_date === d);
    if (there) setKg(String(there.weight_kg));
  }

  async function save() {
    const w = Number(kg.replace(',', '.'));
    if (!(w > 20 && w < 400)) return toast('Enter a weight in kg, e.g. 82.4', { tone: 'error' });
    try {
      await log.mutateAsync({ weight_kg: w, date });
      sound.success();
      toast(`${w} kg logged for ${prettyDay(date).toLowerCase()}`);
      goBack();
    } catch (e) {
      dialog('Could not save', (e as Error).message);
    }
  }

  function remove(w: WeightLog) {
    dialog('Delete this weigh-in?', `${w.weight_kg} kg · ${prettyDay(w.log_date)}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => del.mutate(w.id, { onSuccess: sound.remove }) },
    ]);
  }

  return (
    <Screen tint={C.fat}>
      <SheetHeader title="Log weight" />

      <Card style={{ gap: Space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <IconButton icon="chevronLeft" label="Previous day" onPress={() => goTo(addDays(date, -1))} />
          <View style={{ alignItems: 'center' }}>
            <Txt variant="heading">{prettyDay(date)}</Txt>
            <Txt variant="caption" color={C.textDim}>{onDay ? `Logged: ${onDay.weight_kg} kg — saving replaces it` : 'No weigh-in yet'}</Txt>
          </View>
          <IconButton icon="chevronRight" label="Next day" onPress={() => goTo(addDays(date, 1))} color={date === today ? C.border : undefined} />
        </Row>
        <Field label="Weight" suffix="kg" keyboardType="decimal-pad" value={kg} onChangeText={setKg} autoFocus onSubmitEditing={save} />
        <Button title="Save" onPress={save} loading={log.isPending} />
        <Txt variant="caption" color={C.textFaint}>
          One weigh-in per day. Forgot one? Step back with the arrow. Your latest weight also scales strength ranks.
        </Txt>
      </Card>

      {recent.length ? (
        <Card style={{ gap: Space.xs }}>
          <Txt variant="heading">Recent weigh-ins</Txt>
          {recent.map((w, i) => {
            const prev = recent[i + 1];
            const diff = prev ? w.weight_kg - prev.weight_kg : 0;
            return (
              <Row key={w.id} style={{ justifyContent: 'space-between', paddingVertical: Space.sm }}>
                <Txt color={C.textDim} style={{ flex: 1 }} onPress={() => goTo(w.log_date)}>{prettyDay(w.log_date)}</Txt>
                {prev && diff ? (
                  <Txt variant="caption" color={C.textDim} style={{ fontVariant: ['tabular-nums'] }}>{signed(diff)}</Txt>
                ) : null}
                <Txt style={{ fontWeight: '700', width: 76, textAlign: 'right', fontVariant: ['tabular-nums'] }} onPress={() => goTo(w.log_date)}>
                  {`${w.weight_kg} kg`}
                </Txt>
                <IconButton icon="trash" label={`Delete weigh-in for ${prettyDay(w.log_date)}`} size={30} color={C.textDim} onPress={() => remove(w)} />
              </Row>
            );
          })}
          <Txt variant="caption" color={C.textFaint}>Tap a weigh-in to correct it.</Txt>
        </Card>
      ) : null}
    </Screen>
  );
}
