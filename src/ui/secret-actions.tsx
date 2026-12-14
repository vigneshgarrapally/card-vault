import { Pressable, Text } from 'react-native';

import { makeStyles, useTheme } from './appearance';
import { Button } from './button';
import { IconButton } from './icon-button';
import { CopyIcon, FingerprintIcon } from './icons';
import { fonts } from './theme';
import { useCheckName } from '../vault/use-check-name';

interface Props {
  /** What it is, as in "Show account number". */
  what: string;
  shown: boolean;
  onShow: () => void;
  onHide: () => void;
  onCopy: () => void;
}

/** Show (fingerprint) or Hide, then Copy: the right side of a secret value's row. */
export function SecretActions({ what, shown, onShow, onHide, onCopy }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const check = useCheckName();
  return (
    <>
      {shown ? (
        <Button variant="text" label="Hide" onPress={onHide} />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Show ${what}, asks for ${check}`}
          onPress={onShow}
          style={styles.show}
        >
          <FingerprintIcon size={16} color={colors.accentText} />
          <Text style={styles.showText}>Show</Text>
        </Pressable>
      )}
      <IconButton filled label={`Copy ${what}`} onPress={onCopy}>
        <CopyIcon color={colors.text} />
      </IconButton>
    </>
  );
}

const useStyles = makeStyles((c) => ({
  show: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: c.accentSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  showText: { fontFamily: fonts.bodySemi, fontSize: 13, color: c.accentText },
}));
