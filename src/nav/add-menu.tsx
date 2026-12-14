import { router, type Href } from 'expo-router';
import { useEffect, type ComponentType } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { makeStyles, useTheme } from '@/ui/appearance';
import { BankIcon, CloseIcon, CreditCardIcon, DebitCardIcon, GiftIcon } from '@/ui/icons';
import { fonts } from '@/ui/theme';

/** Open from the bar's + or an empty screen's Add button. */
const useAddMenu = create<{ open: boolean }>(() => ({ open: false }));
export const openAddMenu = () => {
  useAddMenu.setState({ open: true });
};
const close = () => {
  useAddMenu.setState({ open: false });
};

// Design 4b: icon centres relative to the + (dx right, dy up).
const CHOICES: {
  label: string;
  href: Href;
  color: string;
  Icon: ComponentType<{ color: string; size?: number }>;
  dx: number;
  dy: number;
}[] = [
  {
    label: 'Credit card',
    href: '/card/edit?kind=credit',
    color: '#7DD3FC',
    Icon: CreditCardIcon,
    dx: -135,
    dy: 44,
  },
  {
    label: 'Debit card',
    href: '/card/edit?kind=debit',
    color: '#5EEAD4',
    Icon: DebitCardIcon,
    dx: -64,
    dy: 127,
  },
  {
    label: 'Bank account',
    href: '/account/edit',
    color: '#D4F27A', // the accent fill, same in both themes
    Icon: BankIcon,
    dx: 64,
    dy: 127,
  },
  { label: 'Gift card', href: '/gift/edit', color: '#FDBA74', Icon: GiftIcon, dx: 135, dy: 44 },
];

/** Where the bar's + sits above the bottom edge (bar 80 tall, + raised 18). */
const PLUS_CENTRE = 68;
const HEIGHT = 340;
const CY = HEIGHT - PLUS_CENTRE;

/** The Add menu (4b): four choices on a half circle around the +, over a scrim. */
export function AddMenu() {
  const colors = useTheme();
  const styles = useStyles();
  const open = useAddMenu((s) => s.open);
  const { bottom } = useSafeAreaInsets();
  // Locking unmounts the vault screens; don't reopen the menu after the next unlock.
  useEffect(() => close, []);

  return (
    <Modal
      visible={open}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={close}
    >
      <Pressable accessibilityLabel="Close" style={styles.scrim} onPress={close} />
      <View style={[styles.panel, { height: HEIGHT + bottom }]} pointerEvents="box-none">
        <Text style={styles.title}>What are you adding?</Text>
        <View style={[styles.round, styles.half]} />
        <View style={[styles.round, styles.hole]} />
        {CHOICES.map(({ label, href, color, Icon, dx, dy }) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => {
              close();
              router.push(href);
            }}
            style={[styles.choice, { top: CY - dy - 28, marginLeft: dx - 48 }]}
          >
            <View style={[styles.icon, { backgroundColor: color }]}>
              <Icon size={24} color={colors.onAccent} />
            </View>
            <Text style={styles.label}>{label}</Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={close}
          style={styles.close}
        >
          <CloseIcon size={24} color={colors.bg} />
        </Pressable>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((c) => ({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: c.scrim },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  title: {
    position: 'absolute',
    top: CY - 264,
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: fonts.heading,
    fontSize: 20,
    // Sits on the scrim, which is dark in both themes.
    color: '#FFFFFF',
  },
  round: { position: 'absolute', left: '50%' },
  half: {
    top: CY - 212,
    marginLeft: -212,
    width: 424,
    height: 424,
    borderRadius: 212,
    backgroundColor: c.menu,
    borderWidth: 1,
    borderColor: c.menuLine,
  },
  hole: {
    top: CY - 46,
    marginLeft: -46,
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: c.bg,
  },
  choice: { position: 'absolute', left: '50%', width: 96, alignItems: 'center', gap: 6 },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  label: { fontFamily: fonts.bodySemi, fontSize: 12, color: c.text },
  close: {
    position: 'absolute',
    top: CY - 30,
    left: '50%',
    marginLeft: -30,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: c.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
