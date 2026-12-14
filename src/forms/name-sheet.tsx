import { useState } from 'react';
import { Text, View } from 'react-native';

import { makeStyles } from '@/ui/appearance';
import { Button } from '@/ui/button';
import { Sheet } from '@/ui/sheet';
import { TextField } from '@/ui/text-field';
import { fonts } from '@/ui/theme';

interface Props {
  title: string;
  initial?: string;
  onSave: (name: string) => Promise<void>;
  onClose: () => void;
  /** Shown as "Remove"; throw an Error with a message to show it instead of closing. */
  onDelete?: () => Promise<void>;
}

/** One-field sheet for adding or renaming a person. Mount it only while open. */
export function NameSheet({ title, initial = '', onSave, onClose, onDelete }: Props) {
  const styles = useStyles();
  const [name, setName] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);

  const run = (fn: () => Promise<void>) => async () => {
    try {
      await fn();
      onClose();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  return (
    <Sheet visible title={title} onClose={onClose}>
      <TextField
        label="Name"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        autoFocus
        placeholder="e.g. Spouse, Father"
      />
      {problem ? (
        <Text accessibilityLiveRegion="polite" style={styles.problem}>
          {problem}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Button
          label="Save"
          disabled={!name.trim()}
          onPress={() => void run(() => onSave(name))()}
        />
        {onDelete ? (
          <Button variant="text" label="Remove" onPress={() => void run(onDelete)()} />
        ) : null}
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((c) => ({
  actions: { gap: 8, marginTop: 4 },
  problem: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: c.danger },
}));
