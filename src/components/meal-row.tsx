import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { C, Space } from '@/constants/theme';
import { useMealActions } from '@/lib/meal-actions';
import type { Meal } from '@/lib/types';

import { pressFx } from './motion';
import { fmt, Row, tap, Txt } from './ui';

export function MealRow({ meal }: { meal: Meal }) {
  const actions = useMealActions();

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/add-meal', params: { date: meal.log_date, id: meal.id } })}
      // Deletes straight away; the toast that follows can undo it.
      onLongPress={() => (tap(), actions.del(meal))}
      style={({ pressed }) => pressFx(pressed, 0.99)}>
      <Row style={{ justifyContent: 'space-between', paddingVertical: Space.sm + 2, borderTopWidth: 1, borderTopColor: C.line }} gap={Space.md}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt numberOfLines={1} style={{ fontWeight: '700' }}>{meal.name}</Txt>
          <Txt variant="caption" color={C.textDim} style={{ fontSize: 12 }}>
            {`P ${Math.round(meal.protein)}g · C ${Math.round(meal.carbs)}g · F ${Math.round(meal.fat)}g`}
            {meal.servings !== 1 ? ` · ×${meal.servings}` : ''}
          </Txt>
        </View>
        <Txt variant="num" style={{ fontSize: 14 }}>{fmt(meal.calories)}</Txt>
      </Row>
    </Pressable>
  );
}
