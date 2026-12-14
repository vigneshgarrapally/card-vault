import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { makeStyles, useTheme } from './appearance';

// The app logo ("Jharokha wallet"); same shapes as assets/images/logo/logo-mark.svg.
const MARIGOLD = '#F2A33A';
const KUMKUM = '#E2533F';
const PEACOCK = '#1E9A9E';

/** A 40×26 card with 5 rounded corners, top-left at (x, y). */
const card = (x: number, y: number) =>
  `M${String(x + 5)} ${String(y)}h30a5 5 0 0 1 5 5v16a5 5 0 0 1-5 5h-30a5 5 0 0 1-5-5v-16a5 5 0 0 1 5-5z`;

function LogoMark({ size }: { size: number }) {
  const colors = useTheme();
  // Gaps between the layers are drawn in the tile's colour.
  const gap = { stroke: colors.surface, strokeWidth: 2.5 };
  return (
    <Svg width={size} height={size} viewBox="24 24 60 60">
      <Path d={card(32, 28)} fill={PEACOCK} {...gap} transform="rotate(-9 52 41)" />
      <Path d={card(35, 33)} fill={KUMKUM} {...gap} transform="rotate(-2 55 46)" />
      <Path d={card(37, 38)} fill={MARIGOLD} {...gap} transform="rotate(6 57 51)" />
      <Path
        d="M28 60 Q28 56 32 56 H44 C48 56 50 52 54 47 C58 52 60 56 64 56 H76 Q80 56 80 60 V74 A6 6 0 0 1 74 80 H34 A6 6 0 0 1 28 74 Z"
        fill={colors.accent}
        {...gap}
      />
      <Circle cx={54} cy={64} r={3.6} fill={colors.surface} />
      <Path d="M52.2 66 L51.3 72 H56.7 L55.8 66 Z" fill={colors.surface} />
    </Svg>
  );
}

/** The app logo on a graphite tile (64 on Setup, 88 on Unlock). */
export function VaultBadge({ size }: { size: 64 | 88 }) {
  const styles = useStyles();
  return (
    <View
      accessible={false}
      style={[styles.badge, { width: size, height: size, borderRadius: size === 64 ? 20 : 28 }]}
    >
      <LogoMark size={size === 64 ? 48 : 66} />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  badge: { backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
}));
