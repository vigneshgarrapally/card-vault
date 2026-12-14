import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { makeStyles } from './appearance';
import { Sheet } from './sheet';
import { fonts } from './theme';

interface Props {
  title: string;
  message?: string | undefined;
  items: { id: string; title: string; meta: string }[];
  note?: string;
  onClose: () => void;
  /** The buttons. */
  children: ReactNode;
}

/** A sheet that names the cards and accounts an action is about (delete, still in use). */
export function ItemListSheet({ title, message, items, note, onClose, children }: Props) {
  const styles = useStyles();
  return (
    <Sheet visible title={title} onClose={onClose}>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {items.length ? (
        <View>
          {items.map((it) => (
            <View key={it.id} style={styles.item}>
              <Text style={styles.title}>{it.title}</Text>
              <Text style={styles.meta}>{it.meta}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}
      <View style={styles.actions}>{children}</View>
    </Sheet>
  );
}

const useStyles = makeStyles((c) => ({
  message: { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, color: c.textSoft },
  item: { gap: 2, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.divider },
  title: { fontFamily: fonts.body, fontSize: 15, color: c.text },
  meta: { fontFamily: fonts.body, fontSize: 12, color: c.textMuted },
  note: { fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: c.textMuted },
  actions: { gap: 8, marginTop: 4 },
}));
