import { Pressable, Text, View } from 'react-native';

import { makeStyles } from '@/ui/appearance';
import { fonts } from '@/ui/theme';

interface Props {
  title: string;
  sub: string;
  action: string;
  /** The action button's spoken label. */
  label: string;
  onPress: () => void;
}

/** A warning row at the top of Profile with one action (export overdue, reminders off). */
export function ActionBanner({ title, sub, action, label, onPress }: Props) {
  const styles = useStyles();
  return (
    <View accessibilityRole="alert" style={styles.banner}>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={styles.action}
      >
        <Text style={styles.actionText}>{action}</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  banner: {
    minHeight: 52,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: c.warnSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.bodySemi, fontSize: 14, color: c.warn },
  sub: { fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: c.warnSub },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  actionText: { fontFamily: fonts.bodySemi, fontSize: 14, color: c.warn },
}));
