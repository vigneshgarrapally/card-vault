import * as Print from 'expo-print';

import { whilePicking } from '@/vault/auto-lock';

/** Opens Android's print dialog (which offers "Save as PDF") with the key on one page. */
export function printRecoveryKey(recoveryKey: string): Promise<void> {
  const groups = recoveryKey
    .split('-')
    .map((g) => `<span>${g}</span>`)
    .join('');
  return whilePicking(() =>
    Print.printAsync({
      html: `<!doctype html><html><body style="font-family:sans-serif;padding:48px">
<h1>Tijori recovery key</h1>
<p>Opens your vault or a backup if the master password is forgotten. Keep it somewhere safe, off the phone.</p>
<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;font:600 28px monospace;letter-spacing:4px;margin-top:32px">${groups}</div>
</body></html>`,
    }),
  );
}
