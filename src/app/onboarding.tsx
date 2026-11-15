import { router } from 'expo-router';
import { View } from 'react-native';

import { GoalsForm } from '@/components/goals-form';
import { Loading, Screen, Txt } from '@/components/ui';
import { C, Space } from '@/constants/theme';
import { useProfile } from '@/lib/data';

export default function Onboarding() {
  const { data: profile } = useProfile();
  if (!profile) return <Loading />;

  return (
    <Screen tint={C.accent}>
      <View style={{ gap: Space.sm, marginTop: Space.lg }}>
        <Txt variant="kicker" color={C.accent}>Welcome to Ember</Txt>
        <Txt variant="display">Let&apos;s set your goals</Txt>
        <Txt color={C.textDim}>You can change any of this later under Me → Goals.</Txt>
      </View>
      <GoalsForm profile={profile} submitLabel="Start tracking" onDone={() => router.replace('/')} />
    </Screen>
  );
}
