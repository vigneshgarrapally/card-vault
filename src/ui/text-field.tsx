import { useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';

import { makeStyles, useTheme } from './appearance';
import { fonts } from './theme';

interface Props extends Pick<
  TextInputProps,
  | 'value'
  | 'onChangeText'
  | 'onSubmitEditing'
  | 'autoFocus'
  | 'keyboardType'
  | 'placeholder'
  | 'multiline'
  | 'maxLength'
  | 'autoCapitalize'
  | 'editable'
> {
  label: string;
  hint?: string;
  error?: string | null;
  secret?: boolean;
  mono?: boolean;
}

export function TextField({ label, hint, error, secret, mono, autoCapitalize, ...input }: Props) {
  const colors = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...input}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        secureTextEntry={secret}
        autoCapitalize={autoCapitalize ?? (mono ? 'characters' : 'none')}
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        onFocus={() => {
          setFocused(true);
        }}
        onBlur={() => {
          setFocused(false);
        }}
        placeholderTextColor={colors.textMuted}
        style={[
          styles.input,
          mono && styles.mono,
          input.multiline && styles.multiline,
          focused && styles.focused,
          error ? styles.errorBorder : null,
        ]}
      />
      {error ? (
        <Text style={[styles.note, styles.error]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={styles.note}>{hint}</Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  wrap: { gap: 6 },
  label: { fontSize: 13, fontFamily: fonts.bodyMedium, color: c.textMuted },
  input: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.surface,
    color: c.text,
    fontSize: 15,
    fontFamily: fonts.body,
    paddingHorizontal: 12,
  },
  mono: { fontFamily: fonts.mono, letterSpacing: 1 },
  multiline: { height: 96, paddingTop: 12, textAlignVertical: 'top', lineHeight: 21 },
  focused: { borderWidth: 1.5, borderColor: c.accentText },
  errorBorder: { borderWidth: 1.5, borderColor: c.danger },
  note: { fontSize: 12, lineHeight: 17, fontFamily: fonts.body, color: c.textMuted },
  error: { color: c.danger },
}));
