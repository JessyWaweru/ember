import { Platform, Share, View } from 'react-native';

import { dialog } from '@/components/dialog';
import { toast } from '@/components/toast';
import { Button, Card, Divider, Loading, PageHeader, Row, Screen, Txt } from '@/components/ui';
import { C, Fonts, Space } from '@/constants/theme';
import { useRotateWidgetToken, useWidgetSnapshot } from '@/lib/data';
import { buildScriptableScript, EMBER_WEB_URL, widgetFeedUrl } from '@/lib/scriptable';
import { sound } from '@/lib/sound';

const MODES = [
  { param: 'calories', desc: 'Calories left/over, macros & what you’ve eaten today' },
  { param: 'train', desc: 'Training rank & workouts logged today' },
  { param: 'habits', desc: 'Habits % completed today (ring + checklist)' },
  { param: 'habits30', desc: 'Full-month calendar with filling rings (solid purple at 100%)' },
  { param: 'habits30:Name', desc: 'Full-month calendar for one habit (e.g. habits30:Cardio)' },
  { param: '(leave blank)', desc: 'All-in-one dashboard' },
];

async function copyText(text: string, label: string) {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      sound.success();
      toast(`Copied ${label}`);
      return;
    }
    await Share.share({ message: text });
  } catch (e) {
    if ((e as Error).name !== 'AbortError') dialog('Could not copy', (e as Error).message);
  }
}

export default function WidgetsSetup() {
  const snapshot = useWidgetSnapshot();
  const rotate = useRotateWidgetToken();

  const origin =
    Platform.OS === 'web' && typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : EMBER_WEB_URL;

  if (snapshot.isPending) return <Loading />;

  const token = snapshot.data?.token;
  const feedUrl = token ? widgetFeedUrl(token, origin) : '';
  const script = token ? buildScriptableScript(token, origin) : '';

  async function downloadScript() {
    if (!script) return;
    try {
      if (Platform.OS === 'web') {
        const file = new File([script], 'Ember.js', { type: 'text/javascript' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file] });
        } else {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(file);
          a.download = 'Ember.js';
          a.click();
          URL.revokeObjectURL(a.href);
          toast('Saved Ember.js');
        }
      } else {
        await Share.share({ message: script });
      }
      sound.success();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') dialog('Could not save', (e as Error).message);
    }
  }

  return (
    <Screen back tint={C.burn}>
      <PageHeader
        kicker="iPhone · Scriptable"
        title="Widgets"
        tagline="Live Calories, Habits and Training on your Home Screen."
        color={C.burn}
      />

      {snapshot.isError || !token ? (
        <Card tone={C.accent} style={{ gap: Space.md }}>
          <Txt variant="heading">One-time setup needed</Txt>
          <Txt color={C.textDim}>
            Run <Txt style={{ fontFamily: Fonts.mono }} color={C.text}>supabase/updates/006-widget-snapshots.sql</Txt> in your
            Supabase SQL Editor, then reopen this page to get your personal Scriptable widget script.
          </Txt>
          <Button title="Check again" variant="secondary" onPress={() => snapshot.refetch()} />
        </Card>
      ) : (
        <>
          <Card tone={C.burn} style={{ gap: Space.md }}>
            <Txt variant="heading">1. Add script to Scriptable</Txt>
            <Txt color={C.textDim}>
              Your personal feed link is already built into the script. Copy it, open Scriptable, tap +, paste, and name it{' '}
              <Txt style={{ fontWeight: '700' }}>Ember</Txt>.
            </Txt>
            <Row gap={Space.sm}>
              <Button title="Copy script" color={C.burn} style={{ flex: 1 }} onPress={() => copyText(script, 'Scriptable script')} />
              <Button title="Save Ember.js" variant="secondary" style={{ flex: 1 }} onPress={downloadScript} />
            </Row>
          </Card>

          <Card style={{ gap: Space.md }}>
            <Txt variant="heading">2. Add widget to Home Screen</Txt>
            <View style={{ gap: Space.xs }}>
              <Txt color={C.textDim}>• Long-press your iPhone Home Screen → Edit → Add Widget → Scriptable.</Txt>
              <Txt color={C.textDim}>• Pick Small, Medium, or Large, then tap the widget to configure it.</Txt>
              <Txt color={C.textDim}>• Set Script to <Txt style={{ fontWeight: '700' }}>Ember</Txt> and When Interacting to <Txt style={{ fontWeight: '700' }}>Open URL</Txt>.</Txt>
            </View>
            <Divider />
            <Txt variant="caption" color={C.textDim} style={{ fontWeight: '700' }}>Widget Parameter (optional)</Txt>
            <View style={{ gap: Space.xs }}>
              {MODES.map((m) => (
                <Row key={m.param} gap={Space.sm} style={{ alignItems: 'flex-start' }}>
                  <Txt variant="caption" color={C.burn} style={{ fontFamily: Fonts.mono, width: 108 }}>{m.param}</Txt>
                  <Txt variant="caption" color={C.textDim} style={{ flex: 1 }}>{m.desc}</Txt>
                </Row>
              ))}
            </View>
          </Card>

          <Card style={{ gap: Space.md }}>
            <Txt variant="heading">Private feed link</Txt>
            <Txt variant="caption" color={C.textDim}>
              Anyone with this link can view your widget totals (read-only). Reset it anytime if you ever share it by mistake.
            </Txt>
            <Txt variant="caption" color={C.textFaint} numberOfLines={2} style={{ fontFamily: Fonts.mono }}>
              {feedUrl}
            </Txt>
            <Row gap={Space.sm}>
              <Button title="Copy URL" variant="secondary" style={{ flex: 1 }} onPress={() => copyText(feedUrl, 'widget URL')} />
              <Button
                title="Reset link"
                variant="danger"
                style={{ flex: 1 }}
                loading={rotate.isPending}
                onPress={() =>
                  dialog('Reset widget link?', 'Existing Scriptable widgets will stop updating until you paste the new script.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Reset', style: 'destructive', onPress: () => rotate.mutate(undefined, { onSuccess: () => (sound.success(), toast('New link generated')) }) },
                  ])
                }
              />
            </Row>
          </Card>
        </>
      )}
    </Screen>
  );
}
