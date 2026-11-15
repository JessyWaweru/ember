import { useId } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Polygon, Stop } from 'react-native-svg';

import { gradient } from '@/constants/theme';
import { hexToHsv, hsvToHex } from '@/lib/color';
import type { TIERS } from '@/lib/tiers';

type Tier = (typeof TIERS)[number];

// One glyph per tier, drawn in a 24×24 box. Metals share a star and are told apart by their colour.
const STAR = 'M12 2.6l2.85 6.05 6.55.9-4.75 4.6 1.15 6.55L12 17.55 6.2 20.7l1.15-6.55L2.6 9.55l6.55-.9z';
const GLYPH: Record<Tier['name'], { d: string; outline?: boolean }> = {
  Rookie: { d: 'M12 6.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11z', outline: true },
  Bronze: { d: STAR },
  Silver: { d: STAR },
  Gold: { d: STAR },
  Platinum: { d: 'M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10z' },
  Diamond: { d: 'M6.6 4h10.8l4.1 5.6L12 21 2.5 9.6zM2.5 9.6h19M9.2 4L7.4 9.6 12 21l4.6-11.4L14.8 4', outline: true },
  Master: { d: 'M3 8.2l4.6 4L12 5l4.4 7.2 4.6-4-1.8 10.3H4.8z' },
  Legend: { d: 'M12.4 2c.9 3.6 5.3 5.6 5.3 11a5.7 5.7 0 01-11.4 0c0-2 .8-3.5 2.1-4.6.2 1.6.9 2.6 2 3 .3-3-.2-6.4 2-9.4z' },
};

/** The same hue, lighter or darker, for the badge's metal sheen. */
function shade(hex: string, dv: number, ds = 0) {
  const { h, s, v } = hexToHsv(hex);
  return hsvToHex({ h, s: Math.max(0, Math.min(1, s + ds)), v: Math.max(0, Math.min(1, v + dv)) });
}

const hex = (c: number, r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90);
    return `${(c + r * Math.cos(a)).toFixed(2)},${(c + r * Math.sin(a)).toFixed(2)}`;
  }).join(' ');

/**
 * A rank as a struck badge: a hexagon of the tier's metal around a dark face with the tier's glyph,
 * and three pips underneath for the division (more filled = higher).
 */
export function RankBadge({ tier, size = 56, division }: { tier: Tier; size?: number; division?: number | null }) {
  const id = `badge${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const c = size / 2;
  const edge = Math.max(2, size * 0.075);
  const R = c - edge / 2 - 1;
  const glyph = GLYPH[tier.name];
  const g = size * 0.42; // glyph box
  const pip = Math.max(4, size * 0.07);

  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        {/* the badge's own light */}
        <View
          pointerEvents="none"
          style={[
            { position: 'absolute', width: size * 1.7, height: size * 1.7, borderRadius: size },
            gradient(`radial-gradient(circle, ${tier.color}47 0%, ${tier.color}00 66%)`),
          ]}
        />
        <Svg width={size} height={size}>
          <Defs>
            <LinearGradient id={`${id}m`} x1="0.15" y1="0" x2="0.85" y2="1">
              <Stop offset="0" stopColor={shade(tier.color, 0.25, -0.25)} />
              <Stop offset="0.5" stopColor={tier.color} />
              <Stop offset="1" stopColor={shade(tier.color, -0.4)} />
            </LinearGradient>
            <LinearGradient id={`${id}f`} x1="0.5" y1="0" x2="0.5" y2="1">
              <Stop offset="0" stopColor={shade(tier.color, -0.62, -0.1)} />
              <Stop offset="1" stopColor="#101014" />
            </LinearGradient>
          </Defs>
          <Polygon points={hex(c, R)} fill={`url(#${id}f)`} stroke={`url(#${id}m)`} strokeWidth={edge} strokeLinejoin="round" />
          {/* a thin inner line, like the rim of a coin */}
          <Polygon points={hex(c, R - edge * 1.15)} fill="none" stroke={tier.color} strokeOpacity={0.28} strokeWidth={Math.max(0.75, size / 90)} strokeLinejoin="round" />
          <G transform={`translate(${c - g / 2} ${c - g / 2}) scale(${g / 24})`}>
            {glyph.outline ? (
              <Path d={glyph.d} fill="none" stroke={`url(#${id}m)`} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
            ) : (
              <Path d={glyph.d} fill={`url(#${id}m)`} stroke={`url(#${id}m)`} strokeWidth={1} strokeLinejoin="round" />
            )}
            {tier.name === 'Rookie' ? <Circle cx={12} cy={12} r={1.6} fill={tier.color} /> : null}
          </G>
        </Svg>
      </View>
      {division ? (
        <View
          style={{
            marginTop: -size * 0.1,
            backgroundColor: '#101014',
            borderWidth: 1,
            borderColor: tier.color + '8C',
            borderRadius: pip,
            paddingHorizontal: pip * 0.9,
            paddingVertical: pip * 0.55,
            flexDirection: 'row',
            gap: pip * 0.5,
          }}>
          {[1, 2, 3].map((n) => (
            <View key={n} style={{ width: pip * 1.5, height: pip * 0.8, borderRadius: pip / 2, backgroundColor: n <= division ? tier.color : tier.color + '33' }} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
