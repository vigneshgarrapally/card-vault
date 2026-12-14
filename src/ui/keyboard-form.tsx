import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

interface Props {
  children: ReactNode;
  /** Stays pinned under the scrolling fields and rises with them (e.g. the Save button). */
  footer?: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
}

/**
 * Every full-screen form goes inside this (sheets use Sheet, which does the same).
 * With Android edge-to-edge the window no longer resizes for the keyboard, so padding the
 * whole form lifts the fields and the footer above it; the scroll view keeps the focused field in view.
 */
export function KeyboardForm({ children, footer, contentContainerStyle }: Props) {
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={contentContainerStyle}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
