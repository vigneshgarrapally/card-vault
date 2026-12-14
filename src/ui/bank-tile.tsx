import sbiLogo from '../../assets/banks/sbi.png';
import hdfcLogo from '../../assets/banks/hdfc.png';
import iciciLogo from '../../assets/banks/icici.png';
import axisLogo from '../../assets/banks/axis.png';
import kotakLogo from '../../assets/banks/kotak.png';
import pnbLogo from '../../assets/banks/pnb.png';
import bobLogo from '../../assets/banks/bob.png';
import canaraLogo from '../../assets/banks/canara.png';
import unionLogo from '../../assets/banks/union.png';
import indianLogo from '../../assets/banks/indian.png';
import indusindLogo from '../../assets/banks/indusind.png';
import idfcLogo from '../../assets/banks/idfc.png';
import centralLogo from '../../assets/banks/central.png';
import iobLogo from '../../assets/banks/iob.png';
import ucoLogo from '../../assets/banks/uco.png';
import idbiLogo from '../../assets/banks/idbi.png';
import auLogo from '../../assets/banks/au.png';
import boiLogo from '../../assets/banks/boi.png';
import yesLogo from '../../assets/banks/yes.png';
import federalLogo from '../../assets/banks/federal.png';
import hsbcLogo from '../../assets/banks/hsbc.png';

import { Image, Text, View, type ImageSourcePropType } from 'react-native';

import { makeStyles } from './appearance';
import { fonts } from './theme';

/**
 * Logos of the built-in banks, by bank name (see assets/banks). Trademarks of the banks:
 * bundled for this private family app only. Custom banks show their short code.
 */
const LOGOS: Record<string, ImageSourcePropType | undefined> = {
  'State Bank of India': sbiLogo,
  'HDFC Bank': hdfcLogo,
  'ICICI Bank': iciciLogo,
  'Axis Bank': axisLogo,
  'Kotak Mahindra Bank': kotakLogo,
  'Punjab National Bank': pnbLogo,
  'Bank of Baroda': bobLogo,
  'Canara Bank': canaraLogo,
  'Union Bank of India': unionLogo,
  'Indian Bank': indianLogo,
  'IndusInd Bank': indusindLogo,
  'IDFC FIRST Bank': idfcLogo,
  'Central Bank of India': centralLogo,
  'Indian Overseas Bank': iobLogo,
  'UCO Bank': ucoLogo,
  'IDBI Bank': idbiLogo,
  'AU Small Finance Bank': auLogo,
  'Bank of India': boiLogo,
  'Yes Bank': yesLogo,
  'Federal Bank': federalLogo,
  HSBC: hsbcLogo,
};

const logoFor = (name: string) => LOGOS[name.trim()];

interface Props {
  name: string;
  short_code: string;
  color: string;
  size?: number;
}

/** The bank's square: its logo when bundled, else its short code on its colour. */
export function BankTile({ name, short_code, color, size = 40 }: Props) {
  const styles = useStyles();
  const logo = logoFor(name);
  const box = { width: size, height: size, borderRadius: size * 0.3 };
  if (logo) {
    return <Image accessibilityIgnoresInvertColors source={logo} style={[box, styles.logo]} />;
  }
  return (
    <View style={[box, styles.code, { backgroundColor: color }]}>
      <Text style={styles.codeText}>{short_code}</Text>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  logo: { backgroundColor: '#FFFFFF' },
  code: { alignItems: 'center', justifyContent: 'center' },
  // Tile colours are the same in both themes, so the code is white on them (like card art).
  codeText: { fontFamily: fonts.bodySemi, fontSize: 11, color: '#FFFFFF' },
}));
