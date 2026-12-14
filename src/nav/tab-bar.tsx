import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/ui/appearance';
import { BanksIcon, GiftIcon, OverviewIcon, PlusIcon, ProfileIcon } from '@/ui/icons';
import { fonts } from '@/ui/theme';

import { openAddMenu } from './add-menu';
import { goToTab, TABS, type TabHref } from './tabs';

const ICONS = {
  '/': BanksIcon,
  '/gifts': GiftIcon,
  '/overview': OverviewIcon,
  '/settings': ProfileIcon,
} as const;

function Tab({ current, href, label }: { current: TabHref; href: TabHref; label: string }) {
  const colors = useTheme();
  const styles = useStyles();
  const active = current === href;
  const Icon = ICONS[href];
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={() => {
        goToTab(current, href);
      }}
      style={styles.tab}
    >
      <View style={[styles.pill, active && styles.pillOn]}>
        <Icon color={active ? colors.accentText : colors.textMuted} />
      </View>
      <Text style={[styles.label, active && styles.labelOn]}>{label}</Text>
    </Pressable>
  );
}

/** Banks · Gift cards · + · Overview · Profile (design 4, O1). Shown under the top-level screens. */
export function TabBar({ current }: { current: TabHref }) {
  const colors = useTheme();
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  const [banks, gifts, overview, profile] = TABS;
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { height: 80 + bottom, paddingBottom: bottom }]}
    >
      <Tab current={current} {...banks} />
      <Tab current={current} {...gifts} />
      <View style={styles.tab}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add"
          onPress={openAddMenu}
          style={styles.add}
        >
          <PlusIcon size={28} color={colors.onAccent} />
        </Pressable>
      </View>
      <Tab current={current} {...overview} />
      <Tab current={current} {...profile} />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  bar: {
    flexDirection: 'row',
    backgroundColor: c.bar,
    borderTopWidth: 1,
    borderTopColor: c.barLine,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  // Fixed size and clipping so the highlight is always a pill, never a square (gap #6c).
  pill: {
    width: 56,
    minWidth: 56,
    maxWidth: 56,
    height: 32,
    flexShrink: 0,
    alignSelf: 'center',
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The radius sits on the same style as the fill, so it can't be dropped when it switches on.
  pillOn: { backgroundColor: c.accentSoft, borderRadius: 16, overflow: 'hidden' },
  label: { fontFamily: fonts.bodyMedium, fontSize: 11, color: c.textMuted },
  labelOn: { fontFamily: fonts.bodySemi, color: c.text },
  // 60 px button in a 6 px ring of the page colour, raised 18 px above the bar.
  add: {
    position: 'absolute',
    top: -24,
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 6,
    borderColor: c.bg,
    backgroundColor: c.accent,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
  },
}));
