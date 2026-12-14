import { Fragment } from 'react';
import { Linking, Pressable, Text, useWindowDimensions, View } from 'react-native';

import type { BankGroup, PersonSection } from '@/data/wallet';
import { makeStyles, useTheme } from '@/ui/appearance';
import { BankTile } from '@/ui/bank-tile';
import { IconButton } from '@/ui/icon-button';
import { ChevronIcon, PencilIcon, PhoneIcon } from '@/ui/icons';
import { fonts } from '@/ui/theme';

import { WalletRowView } from './wallet-row';

interface Props {
  group: BankGroup;
  open: boolean;
  onToggle: () => void;
  onEditBank: (id: string) => void;
  /** Whether this person's rows are folded in this bank. */
  isFolded: (personId: string) => boolean;
  onFoldPerson: (personId: string) => void;
}

const DOWN = { transform: [{ rotate: '90deg' }] };
const UP = { transform: [{ rotate: '-90deg' }] };

export function BankGroupCard({
  group,
  open,
  onToggle,
  onEditBank,
  isFolded,
  onFoldPerson,
}: Props) {
  const { bank, summary, initials, due, label, sections } = group;
  const colors = useTheme();
  const styles = useStyles();
  // At large text sizes the initials (and due date) drop to their own line; an open bank's
  // Edit and Call buttons need the width, so its due date goes under the summary too.
  const large = useWindowDimensions().fontScale >= 1.5;
  const people =
    initials.length > 0 && !open ? (
      <View
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={styles.people}
      >
        {initials.map((i, n) => (
          <Text
            key={i + String(n)}
            maxFontSizeMultiplier={1.2}
            style={[styles.initial, n > 0 && styles.overlap]}
          >
            {i}
          </Text>
        ))}
      </View>
    ) : null;
  const dueText = due ? (
    <Text style={[styles.due, due.tone === 'bad' && styles.overdue]}>{due.text}</Text>
  ) : null;
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ expanded: open }}
          onPress={onToggle}
          onLongPress={() => {
            onEditBank(bank.id);
          }}
          style={styles.headMain}
        >
          <BankTile name={bank.name} short_code={bank.short_code} color={bank.color} />
          <View style={styles.texts}>
            <Text style={styles.bankName}>{bank.name}</Text>
            <Text style={styles.muted}>{summary}</Text>
            {large || open ? dueText : null}
            {large ? people : null}
          </View>
          {large ? null : people}
          {large || open ? null : dueText}
          <View style={open ? UP : DOWN}>
            <ChevronIcon color={colors.textMuted} />
          </View>
        </Pressable>
        {open ? (
          <IconButton
            label={`Edit ${bank.name}`}
            onPress={() => {
              onEditBank(bank.id);
            }}
          >
            <PencilIcon color={colors.textMuted} />
          </IconButton>
        ) : null}
        {open && bank.helpline ? (
          <IconButton
            filled
            label={`Call ${bank.name} helpline`}
            onPress={() => void Linking.openURL(`tel:${bank.helpline ?? ''}`)}
          >
            <PhoneIcon color={colors.call} />
          </IconButton>
        ) : null}
      </View>
      {open ? (
        <View style={styles.body}>
          {sections.map((s) => (
            <Section
              key={s.personId}
              section={s}
              folded={isFolded(s.personId)}
              onFold={() => {
                onFoldPerson(s.personId);
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Section({
  section: { heading, count, items },
  folded,
  onFold,
}: {
  section: PersonSection;
  folded: boolean;
  onFold: () => void;
}) {
  const colors = useTheme();
  const styles = useStyles();
  const showRows = heading === null || !folded;
  return (
    <>
      {heading !== null ? (
        <Pressable
          accessibilityRole="header"
          accessibilityLabel={
            folded
              ? `${heading}, folded, ${String(count)} item${count === 1 ? '' : 's'}`
              : `${heading}, open`
          }
          accessibilityState={{ expanded: !folded }}
          accessibilityHint={folded ? `Shows ${heading}'s rows` : `Hides ${heading}'s rows`}
          onPress={onFold}
          style={styles.heading}
        >
          <Text style={styles.headingText}>
            {folded ? `${heading} · ${String(count)}` : heading}
          </Text>
          <View style={folded ? null : DOWN}>
            <ChevronIcon size={16} color={colors.textMuted} />
          </View>
        </Pressable>
      ) : null}
      {showRows
        ? items.map(({ row, children }, i) => (
            <Fragment key={row.id}>
              {i > 0 ? <View style={styles.inset} /> : null}
              <WalletRowView row={row} />
              {children.length > 0 ? (
                <View style={styles.children}>
                  {children.map((c) => (
                    <WalletRowView key={c.id} row={c} />
                  ))}
                </View>
              ) : null}
            </Fragment>
          ))
        : null}
    </>
  );
}

const useStyles = makeStyles((c) => ({
  card: {
    backgroundColor: c.surface,
    borderRadius: 22,
    paddingHorizontal: 16,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 72 },
  headMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72 },
  body: { borderTopWidth: 1, borderTopColor: c.divider, paddingBottom: 8 },
  texts: { flex: 1, minWidth: 0, gap: 3 },
  bankName: { fontFamily: fonts.bodySemi, fontSize: 16, color: c.text },
  muted: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
  due: { fontFamily: fonts.bodySemi, fontSize: 12, color: c.warn },
  overdue: { color: c.danger },
  people: { flexDirection: 'row', alignItems: 'center' },
  initial: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: c.surface,
    backgroundColor: c.border,
    color: c.badgeText,
    fontFamily: fonts.bodySemi,
    fontSize: 10,
    lineHeight: 20,
    textAlign: 'center',
    overflow: 'hidden',
  },
  overlap: { marginLeft: -6 },
  heading: {
    minHeight: 44,
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingRight: 8,
  },
  headingText: { fontFamily: fonts.bodySemi, fontSize: 13, color: c.textMuted },
  inset: { height: 1, marginLeft: 52, backgroundColor: c.divider },
  children: {
    marginLeft: 19,
    paddingLeft: 19,
    borderLeftWidth: 1.5,
    borderLeftColor: c.border,
    marginTop: -6,
    marginBottom: 4,
  },
}));
