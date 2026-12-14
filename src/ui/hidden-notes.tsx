import { Pressable, Text, View } from 'react-native';

import { makeStyles, useTheme } from './appearance';
import { FingerprintIcon } from './icons';
import { fonts } from './theme';
import { useCheckName } from '../vault/use-check-name';

/**
 * A secret NOTES section on a card or account page: hidden until `onReveal` (which runs the
 * fresh check) supplies the text. `notes` is null while hidden.
 */
export function HiddenNotes({ notes, onReveal }: { notes: string | null; onReveal: () => void }) {
  const colors = useTheme();
  const styles = useStyles();
  const check = useCheckName();
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        NOTES
      </Text>
      {notes === null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Notes are hidden. Show them, asks for ${check}`}
          onPress={onReveal}
          style={styles.hidden}
        >
          <FingerprintIcon color={colors.accentText} />
          <View style={styles.hiddenText}>
            <Text style={styles.hiddenTitle}>Notes are hidden</Text>
            <Text style={styles.hiddenSub}>Tap and use your {check} to read them</Text>
          </View>
        </Pressable>
      ) : (
        <Text style={styles.notes}>{notes}</Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  section: { gap: 8 },
  heading: {
    marginHorizontal: 4,
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 1,
    color: c.textMuted,
  },
  hidden: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: c.borderDashed,
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  hiddenText: { gap: 2 },
  hiddenTitle: { fontFamily: fonts.bodyMedium, fontSize: 14, color: c.text },
  hiddenSub: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
  notes: {
    backgroundColor: c.surface,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 21,
    color: c.text,
  },
}));
