import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Card } from '@/data/cards';
import { formatCardNumber, formatExpiry, NETWORK_LABEL } from '@/data/validation';
import { fonts } from '@/ui/theme';

interface Props {
  card: Card;
  bankCode: string;
  color: string;
  numberShown: boolean;
  /** The CVV while it is revealed. */
  cvv: string | null;
  onPress: () => void;
}

const masked = (last4: string) => `•••• •••• •••• ${last4}`;

/** The card picture. Tapping it shows the full number for 25 s. */
export function CardFace({ card, bankCode, color, numberShown, cvv, onPress }: Props) {
  const number = numberShown ? formatCardNumber(card.number) : masked(card.last4);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        numberShown ? `Card number ${number}` : `Show card number ending ${card.last4}`
      }
      onPress={onPress}
      style={[styles.face, { backgroundColor: color }]}
    >
      <View style={styles.ring} />
      <View style={styles.top}>
        <Text style={styles.brand}>
          {bankCode} · {card.kind.toUpperCase()}
        </Text>
        <Text style={styles.network}>{NETWORK_LABEL[card.network].toUpperCase()}</Text>
      </View>
      <Text style={styles.number}>{number}</Text>
      <View style={styles.bottom}>
        {card.name_on_card ? <Field label="NAME" value={card.name_on_card} /> : null}
        <Field label="EXPIRY" value={formatExpiry(card.expiry_month, card.expiry_year)} mono />
        {card.has_cvv ? <Field label="CVV" value={cvv ?? '•••'} mono /> : null}
      </View>
    </Pressable>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={[styles.fieldValue, mono && styles.mono]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  face: { borderRadius: 20, padding: 20, gap: 14, overflow: 'hidden' },
  ring: {
    position: 'absolute',
    right: -70,
    top: -70,
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: '#FFFFFF', fontFamily: fonts.bodySemi, fontSize: 12, letterSpacing: 1.4 },
  network: {
    color: '#FFFFFF',
    fontFamily: fonts.bodySemi,
    fontSize: 14,
    letterSpacing: 1.1,
    fontStyle: 'italic',
  },
  number: {
    color: '#FFFFFF',
    fontFamily: fonts.mono,
    fontSize: 21,
    letterSpacing: 1.2,
    marginTop: 16,
  },
  bottom: { flexDirection: 'row', gap: 28 },
  field: { gap: 2 },
  fieldLabel: {
    color: '#FFFFFF',
    opacity: 0.85,
    fontFamily: fonts.body,
    fontSize: 11,
    letterSpacing: 0.9,
  },
  fieldValue: { color: '#FFFFFF', fontFamily: fonts.body, fontSize: 15 },
  mono: { fontFamily: fonts.mono },
});
