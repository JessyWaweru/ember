import { View } from 'react-native';

import { C } from '@/constants/theme';
import type { TIERS } from '@/lib/tiers';

import { Txt } from './ui';

/** Hexagon-ish medal: tier emoji on a ring of the tier colour, with pips for the division (more filled = higher). */
export function RankBadge({ tier, size = 56, division }: { tier: (typeof TIERS)[number]; size?: number; division?: number | null }) {
  const pip = Math.max(5, size * 0.075);
  return (
    <View style={{ alignItems: 'center' }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.3,
          transform: [{ rotate: '45deg' }],
          borderWidth: Math.max(2, size / 18),
          borderColor: tier.color,
          backgroundColor: C.cardHigh,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: tier.color,
          shadowOpacity: 0.5,
          shadowRadius: size / 6,
          shadowOffset: { width: 0, height: 0 },
        }}>
        <Txt style={{ fontSize: size * 0.42, transform: [{ rotate: '-45deg' }] }}>{tier.emoji}</Txt>
      </View>
      {division ? (
        <View
          style={{
            marginTop: -size * 0.12,
            backgroundColor: tier.color,
            borderRadius: 6,
            paddingHorizontal: pip * 0.8,
            paddingVertical: pip * 0.55,
            flexDirection: 'row',
            gap: pip * 0.5,
          }}>
          {[1, 2, 3].map((n) => (
            <View
              key={n}
              style={{
                width: pip,
                height: pip,
                borderRadius: pip / 2,
                backgroundColor: n <= division ? '#0B0B0D' : 'rgba(11,11,13,0.22)',
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}
