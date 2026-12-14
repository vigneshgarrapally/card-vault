import * as Clipboard from 'expo-clipboard';

const CLEAR_AFTER_MS = 45_000;

let copied: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Clear the clipboard only if it still holds what we put there. */
export async function clearCopiedIfOurs(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  const ours = copied;
  copied = null;
  if (ours !== null && (await Clipboard.getStringAsync()) === ours) {
    await Clipboard.setStringAsync('');
  }
}

export async function copyAndClearLater(value: string): Promise<void> {
  if (timer) clearTimeout(timer);
  await Clipboard.setStringAsync(value);
  copied = value;
  timer = setTimeout(() => void clearCopiedIfOurs(), CLEAR_AFTER_MS);
}
