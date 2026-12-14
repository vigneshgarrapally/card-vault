import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { makeStyles, useTheme } from './appearance';
import { IconButton } from './icon-button';
import { BackIcon, CloseIcon } from './icons';
import { fonts } from './theme';

interface Props {
  title: string;
  subtitle?: string | undefined;
  /** Back arrow (detail screens) or close cross (forms); none on the wallet. */
  leave?: 'back' | 'close';
  right?: ReactNode;
}

const leaveScreen = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/');
};

export function Header({ title, subtitle, leave, right }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.header, !leave && styles.noLeave]}>
      {leave ? (
        <IconButton label={leave === 'back' ? 'Back' : 'Close'} onPress={leaveScreen}>
          {leave === 'back' ? <BackIcon color={colors.text} /> : <CloseIcon color={colors.text} />}
        </IconButton>
      ) : null}
      <View style={styles.titles}>
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  header: { height: 64, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8 },
  noLeave: { paddingLeft: 20 },
  titles: { flex: 1, minWidth: 0 },
  title: { fontFamily: fonts.heading, fontSize: 22, color: c.text },
  subtitle: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
}));
