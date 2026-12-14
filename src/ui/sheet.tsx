import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { makeStyles } from './appearance';
import { fonts } from './theme';

interface Props {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** A bottom sheet over a dimmed screen. Tapping outside or Back closes it. */
export function Sheet({ visible, title, onClose, children }: Props) {
  const styles = useStyles();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* Padding the whole modal lifts the sheet above the keyboard; shrinking only the sheet
          ("height") left it under the keyboard on Android. */}
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <Pressable accessibilityLabel="Close" style={styles.scrim} onPress={onClose} />
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles((c) => ({
  fill: { flex: 1, backgroundColor: c.scrim },
  scrim: { flex: 1 },
  sheet: {
    maxHeight: '85%',
    backgroundColor: c.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  body: { padding: 20, paddingBottom: 32, gap: 14 },
  title: { fontFamily: fonts.heading, fontSize: 20, color: c.text },
}));
