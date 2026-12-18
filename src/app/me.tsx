import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Platform, Pressable, Share, Switch, View } from 'react-native';

import { DayEndCard } from '@/components/day-end-card';
import { dialog } from '@/components/dialog';
import { pressFx, Rise } from '@/components/motion';
import { toast } from '@/components/toast';
import { Button, Card, Divider, Field, fmt, Icon, IconTile, Loading, PageHeader, Row, Screen, Stat, tap, Txt, type IconName } from '@/components/ui';
import { C, glowShadow, gradient, Space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { useExercises, useProfile, useUpdateProfile, useWeights, useWorkouts } from '@/lib/data';
import { dayStreaks, todayKey } from '@/lib/dates';
import { weekGoalRange } from '@/lib/nutrition';
import { countSessions } from '@/lib/sessions';
import { sound } from '@/lib/sound';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';
import { useBudget } from '@/lib/use-budget';

/** One line in a settings list: an icon, a title with a detail under it, and whatever sits on the right. */
function SettingRow({ icon, color = C.textDim, title, detail, onPress, right, last }: {
  icon: IconName; color?: string; title: string; detail?: string; onPress?: () => void; right?: ReactNode; last?: boolean;
}) {
  const body = (
    <Row gap={Space.md} style={{ paddingVertical: Space.md, borderBottomWidth: last ? 0 : 1, borderBottomColor: C.line }}>
      <IconTile icon={icon} color={color} size={38} />
      <View style={{ flex: 1, gap: 1 }}>
        <Txt style={{ fontWeight: '700' }}>{title}</Txt>
        {detail ? <Txt variant="caption" color={C.textDim}>{detail}</Txt> : null}
      </View>
      {right ?? (onPress ? <Icon name="chevronRight" size={14} color={C.textFaint} /> : null)}
    </Row>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={() => (tap(), onPress())} style={({ pressed }) => pressFx(pressed, 0.99)}>
      {body}
    </Pressable>
  );
}

const signedKg = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n * 10) / 10)} kg`;

export default function Me() {
  // Reached from a link or a reload, this page can render before the profile has arrived.
  const { data: profile } = useProfile();
  return profile ? <MeBody profile={profile} /> : <Loading />;
}

/** "2,000", or "1,800–2,000" when the goal differs between days of the week. */
function calorieLabel(profile: Profile) {
  const { min, max } = weekGoalRange(profile);
  return min === max ? fmt(min) : `${fmt(min)}–${fmt(max)}`;
}

function MeBody({ profile }: { profile: Profile }) {
  const { session } = useAuth();
  const update = useUpdateProfile();
  const { eaten } = useBudget();
  const { data: workouts = [] } = useWorkouts();
  const { data: exercises = [] } = useExercises();
  const { data: weights = [] } = useWeights();
  const [exporting, setExporting] = useState(false);
  const [soundOn, setSoundOn] = useState(sound.enabled);
  const [name, setName] = useState<string | null>(null); // null = not editing

  const streak = useMemo(() => dayStreaks(new Set(eaten?.keys() ?? [])), [eaten]);
  const sorted = useMemo(() => [...weights].sort((a, b) => a.log_date.localeCompare(b.log_date)), [weights]);
  const change = sorted.length > 1 ? sorted[sorted.length - 1].weight_kg - sorted[0].weight_kg : null;
  const shownName = profile.display_name?.trim() || 'You';
  const email = session?.user.email ?? '';

  async function saveName() {
    if (name === null) return;
    try {
      await update.mutateAsync({ display_name: name.trim() || null });
      sound.success();
      setName(null);
    } catch (e) {
      dialog('Could not save', (e as Error).message);
    }
  }

  async function exportData() {
    setExporting(true);
    try {
      const tables = ['profiles', 'meals', 'weight_logs', 'exercises', 'workout_logs', 'habits', 'habit_logs'] as const;
      const results = await Promise.all(tables.map((t) => supabase.from(t).select('*')));
      const failed = results.find((r) => r.error);
      if (failed?.error) throw new Error(failed.error.message);
      const dump = Object.fromEntries(tables.map((t, i) => [t, results[i].data]));
      const json = JSON.stringify({ exported_at: new Date().toISOString(), ...dump }, null, 2);
      if (Platform.OS === 'web') {
        // A real file: on iPhone this opens the share sheet with "Save to Files".
        const fileName = `ember-export-${todayKey()}.json`;
        const file = new File([json], fileName, { type: 'application/json' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file] });
        } else {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(file);
          a.download = fileName;
          a.click();
          URL.revokeObjectURL(a.href);
          toast(`Saved ${fileName}`);
        }
      } else {
        await Share.share({ message: json });
      }
    } catch (e) {
      // Closing the share sheet without picking anything isn't a failure.
      if ((e as Error).name !== 'AbortError') dialog('Export failed', (e as Error).message);
    } finally {
      setExporting(false);
    }
  }

  return (
    <Screen back tint={C.protein}>
      <PageHeader kicker="You" title="Me" tagline="Goals, weight and settings." color={C.protein} />

      <Rise>
        <Card tone={C.protein} style={{ gap: Space.lg }}>
          <Row gap={Space.lg}>
            <View
              style={[
                { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
                gradient(`linear-gradient(140deg, #FF9D8A 0%, ${C.protein} 55%, #B93A4A 100%)`),
                glowShadow(C.protein, 14, 0.5),
              ]}>
              <Txt variant="title" color={C.ink} style={{ fontSize: 24 }}>{(profile.display_name?.trim() || email || '?')[0].toUpperCase()}</Txt>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="heading" numberOfLines={1}>{shownName}</Txt>
              <Txt variant="caption" color={C.textDim} numberOfLines={1}>{email}</Txt>
            </View>
            <Button small variant="secondary" title={name === null ? 'Edit name' : 'Cancel'} onPress={() => setName(name === null ? profile.display_name ?? '' : null)} />
          </Row>
          {name !== null ? (
            <Row gap={Space.sm} style={{ alignItems: 'flex-end' }}>
              <Field style={{ flex: 1 }} label="What should Ember call you?" placeholder="Your name" value={name} onChangeText={setName} autoFocus onSubmitEditing={saveName} />
              <Button title="Save" onPress={saveName} loading={update.isPending} style={{ height: 48 }} />
            </Row>
          ) : null}
          <Divider />
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Stat label="day streak" value={String(streak.current)} color={C.accent} />
            <Stat label="days logged" value={fmt(eaten?.size ?? 0)} align="center" />
            <Stat label="sessions" value={fmt(countSessions(workouts, exercises))} align="center" />
            <Stat label="weight change" value={change === null ? '—' : signedKg(change)} align="flex-end" />
          </Row>
          <Row gap={Space.xs}>
            <Txt variant="caption" color={C.burn}>●</Txt>
            <Txt variant="caption" color={C.textDim} style={{ flex: 1 }}>Synced to your account. Sign in on any phone to pick up where you left off.</Txt>
          </Row>
        </Card>
      </Rise>

      <Rise delay={60}>
        <Card style={{ paddingVertical: Space.xs }}>
          <SettingRow
            icon="target"
            color={C.accent}
            title="Goals"
            detail={`${calorieLabel(profile)} kcal · P ${profile.protein_goal}g · C ${profile.carbs_goal}g · F ${profile.fat_goal}g`}
            onPress={() => router.push('/goals')}
          />
          <SettingRow
            icon="scale"
            color={C.fat}
            title="Weight"
            detail={profile.weight_kg ? `Currently ${profile.weight_kg} kg${profile.goal_weight_kg ? ` · goal ${profile.goal_weight_kg} kg` : ''}` : 'Not set'}
            onPress={() => router.push('/weight')}
          />
          <SettingRow
            icon="chart"
            color={C.habit}
            title="Habit stats"
            detail="Completion, streaks and your year at a glance"
            onPress={() => router.push('/habits-stats')}
            last
          />
        </Card>
      </Rise>

      <Rise delay={90}>
        <DayEndCard />
      </Rise>

      <Rise delay={120}>
        <Card style={{ paddingVertical: Space.xs }}>
          {Platform.OS === 'web' ? (
            <SettingRow
              icon="sound"
              color={C.carbs}
              title="Sounds"
              detail="Taps, check-offs, saves and the fire"
              right={
                <Switch
                  value={soundOn}
                  onValueChange={(on) => {
                    sound.setEnabled(on);
                    setSoundOn(on);
                  }}
                  trackColor={{ true: C.accent, false: C.cardHigh }}
                />
              }
            />
          ) : null}
          <SettingRow
            icon="widgets"
            color={C.burn}
            title="Home-screen widgets"
            detail="Calories, Training and Habits"
            onPress={() =>
              dialog(
                'Home-screen widgets',
                'Ember has three widgets: Calories, Training and Habits. They update whenever you log something in the app.\n\n' +
                  'iPhone: long-press the home screen → Edit → Add Widget → Ember.\n' +
                  'Android: long-press the home screen → Widgets → Ember.\n\n' +
                  'Widgets need the installed app; the web app can’t have them.'
              )
            }
          />
          <SettingRow
            icon="download"
            title="Export my data"
            detail="Everything you’ve logged, as a JSON file"
            onPress={exporting ? undefined : exportData}
            right={exporting ? <Txt variant="caption" color={C.textDim}>Preparing…</Txt> : undefined}
            last
          />
        </Card>
      </Rise>

      <Button
        title="Sign out"
        variant="danger"
        onPress={() =>
          dialog('Sign out?', 'Your data stays safe in your account.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign out', style: 'destructive', onPress: () => supabase.auth.signOut() },
          ])
        }
      />
    </Screen>
  );
}
