import { File, Paths } from 'expo-file-system';
import { z } from 'zod';

import { parseVaultKeys } from '@/crypto/key-wrap';

/** vault.json: wrapped keys and the failed-attempt counter. No secrets. */
const vaultFileSchema = z.object({
  keys: z.unknown().transform(parseVaultKeys),
  failedAttempts: z.number().int().nonnegative(),
  lockedUntil: z.number().nonnegative(), // epoch ms, 0 = not locked
  fingerprint: z.boolean(), // a fingerprint copy of the DEK is in the Keystore
});
export type VaultFile = z.output<typeof vaultFileSchema>;

const file = () => new File(Paths.document, 'vault.json');
const tmpFile = () => new File(Paths.document, 'vault.json.tmp');

const parse = async (f: File): Promise<VaultFile> =>
  vaultFileSchema.parse(JSON.parse(await f.text()));

export async function readVaultFile(): Promise<VaultFile | null> {
  if (file().exists) return parse(file());
  // expo-file-system's overwriting move deletes vault.json before renaming the temp file in,
  // so a crash in between leaves only the temp copy, which is complete by then.
  if (!tmpFile().exists) return null;
  try {
    return await parse(tmpFile());
  } catch {
    // Half-written temp with no vault.json: the very first save never finished, so no vault yet.
    return null;
  }
}

/** Write a temp file, then move it over vault.json. Some valid copy exists at every moment. */
export async function writeVaultFile(v: VaultFile): Promise<void> {
  const tmp = tmpFile();
  await tmp.write(JSON.stringify(v));
  await tmp.move(file(), { overwrite: true });
}
