import Svg, { Circle, Path } from 'react-native-svg';

interface IconProps {
  size?: number;
  color: string;
}

// Paths copied from the design canvas (24×24, 1.8 stroke).
const stroke = {
  fill: 'none',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export function FingerprintIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" stroke={color} {...stroke}>
      <Path d="M12 11v3a6 6 0 0 1-1.5 4" />
      <Path d="M8 12a4 4 0 0 1 8 0v1" />
      <Path d="M5 11a7 7 0 0 1 14 0v2" />
      <Path d="M15 17c.5-1 1-2.5 1-4" />
    </Svg>
  );
}

export function CheckIcon({ size = 14, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" stroke={color} {...stroke} strokeWidth={3}>
      <Path d="M5 12l5 5L20 7" />
    </Svg>
  );
}

function Line({ size = 22, color, d }: IconProps & { d: string[] }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" stroke={color} {...stroke}>
      {d.map((p) => (
        <Path key={p} d={p} />
      ))}
    </Svg>
  );
}

export const BackIcon = (p: IconProps) => <Line {...p} d={['M19 12H5', 'M11 6l-6 6 6 6']} />;
export const CloseIcon = (p: IconProps) => <Line {...p} d={['M6 6l12 12', 'M18 6L6 18']} />;
export const ChevronIcon = (p: IconProps) => <Line size={18} {...p} d={['M9 6l6 6-6 6']} />;
export const PlusIcon = (p: IconProps) => <Line size={20} {...p} d={['M12 5v14', 'M5 12h14']} />;
export const PencilIcon = (p: IconProps) => (
  <Line {...p} d={['M4 20h4L19 9l-4-4L4 16v4', 'M14 6l4 4']} />
);
export const PhoneIcon = (p: IconProps) => (
  <Line
    size={18}
    {...p}
    d={[
      'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
    ]}
  />
);
export const CopyIcon = (p: IconProps) => (
  <Line
    size={18}
    {...p}
    d={[
      'M11 9h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z',
      'M5 15V5a2 2 0 0 1 2-2h8',
    ]}
  />
);
export const LockIcon = (p: IconProps) => (
  <Line
    {...p}
    d={[
      'M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z',
      'M8 11V7a4 4 0 0 1 8 0v4',
    ]}
  />
);

export function SearchIcon({ size = 18, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" stroke={color} {...stroke}>
      <Circle cx={11} cy={11} r={7} />
      <Path d="M20 20l-3.5-3.5" />
    </Svg>
  );
}

// Bottom bar and Add menu (rects and circles drawn as paths).
const CARD = 'M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z';
const GIFT = [
  'M5 8h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z',
  'M3 12h18',
  'M12 8v13',
  'M12 8c-1.5-3-5-3.5-5-1s3 1 5 1',
  'M12 8c1.5-3 5-3.5 5-1s-3 1-5 1',
];
export const BanksIcon = (p: IconProps) => (
  <Line
    {...p}
    d={[
      'M5 6h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z',
      'M3 10h18',
      'M16 15h2',
      'M6 6l9-3 1 3',
    ]}
  />
);
export const GiftIcon = (p: IconProps) => <Line {...p} d={GIFT} />;
export const ProfileIcon = (p: IconProps) => (
  <Line {...p} d={['M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0', 'M4 21a8 8 0 0 1 16 0']} />
);
/** Overview tab: four rounded squares. */
export const OverviewIcon = (p: IconProps) => (
  <Line
    {...p}
    d={[3.5, 13.5].flatMap((y) =>
      [3.5, 13.5].map(
        (x) =>
          `M${String(x + 1.5)} ${String(y)}h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-4a1.5 1.5 0 0 1 1.5-1.5z`,
      ),
    )}
  />
);
export const CreditCardIcon = (p: IconProps) => <Line {...p} d={[CARD, 'M3 10h18']} />;
export const DebitCardIcon = (p: IconProps) => <Line {...p} d={[CARD, 'M7 14h4']} />;
/** Wallet rows: a card with a down arrow (money comes out of the account). */
export const DebitRowIcon = (p: IconProps) => (
  <Line {...p} d={[CARD, 'M12 9v7', 'M9 13l3 3 3-3']} />
);
export const FilterIcon = (p: IconProps) => (
  <Line size={18} {...p} d={['M4 7h16', 'M7 12h10', 'M10 17h4']} />
);
export const BankIcon = (p: IconProps) => (
  <Line {...p} d={['M3 10l9-5 9 5', 'M5 10v8', 'M10 10v8', 'M14 10v8', 'M19 10v8', 'M3 20h18']} />
);

/** Contactless waves. */
export const ContactlessIcon = (p: IconProps) => (
  <Line
    {...p}
    d={[
      'M8.5 9.5a4 4 0 0 1 0 5',
      'M11.8 7.5a7.5 7.5 0 0 1 0 9',
      'M15.1 5.5a11 11 0 0 1 0 13',
      'M5.3 11.3a1 1 0 0 1 0 1.4',
    ]}
  />
);
export const TrashIcon = (p: IconProps) => (
  <Line
    size={20}
    {...p}
    d={['M4 7h16', 'M10 11v6', 'M14 11v6', 'M6 7l1 13h10l1-13', 'M9 7V4h6v3']}
  />
);
