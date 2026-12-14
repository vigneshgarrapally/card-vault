import { createVaultKeys } from '@/crypto/key-wrap';
import { readVaultFile, writeVaultFile } from '@/vault/vault-file';

const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => ({
  Paths: { document: 'doc' },
  File: class {
    name: string;
    constructor(_dir: string, name: string) {
      this.name = name;
    }
    get exists() {
      return mockFiles.has(this.name);
    }
    text() {
      return Promise.resolve(mockFiles.get(this.name) ?? '');
    }
    write(s: string) {
      mockFiles.set(this.name, s);
      return Promise.resolve();
    }
    move(dest: { name: string }) {
      mockFiles.set(dest.name, mockFiles.get(this.name) ?? '');
      mockFiles.delete(this.name);
      return Promise.resolve();
    }
  },
}));

beforeEach(() => {
  mockFiles.clear();
});

test('no file → null', async () => {
  await expect(readVaultFile()).resolves.toBeNull();
});

test('write then read round-trips, via a temp file', async () => {
  const { keys } = await createVaultKeys('a long family phrase', { N: 2 ** 10, r: 8, p: 1 });
  const v = { keys, failedAttempts: 2, lockedUntil: 5, fingerprint: true };
  await writeVaultFile(v);
  expect([...mockFiles.keys()]).toEqual(['vault.json']);
  await expect(readVaultFile()).resolves.toEqual(v);
});

test('a damaged file is rejected, not half-read', async () => {
  mockFiles.set('vault.json', JSON.stringify({ keys: {}, failedAttempts: 0 }));
  await expect(readVaultFile()).rejects.toThrow();
});

test('a crash after move deleted vault.json falls back to the complete temp copy', async () => {
  const { keys } = await createVaultKeys('a long family phrase', { N: 2 ** 10, r: 8, p: 1 });
  const v = { keys, failedAttempts: 0, lockedUntil: 0, fingerprint: false };
  mockFiles.set('vault.json.tmp', JSON.stringify(v));
  await expect(readVaultFile()).resolves.toEqual(v);
});

test('a half-written temp with no vault.json means setup never finished', async () => {
  mockFiles.set('vault.json.tmp', '{"keys":');
  await expect(readVaultFile()).resolves.toBeNull();
});

test('vault.json wins over a leftover temp file', async () => {
  const { keys } = await createVaultKeys('a long family phrase', { N: 2 ** 10, r: 8, p: 1 });
  const v = { keys, failedAttempts: 3, lockedUntil: 0, fingerprint: false };
  mockFiles.set('vault.json', JSON.stringify(v));
  mockFiles.set('vault.json.tmp', '{"keys":');
  await expect(readVaultFile()).resolves.toEqual(v);
});
