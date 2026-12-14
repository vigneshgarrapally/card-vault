import { DEFAULT_PREFS, readPrefs, savePref } from '@/data/prefs';

import { vaultDb } from '../../test-utils/node-db';

test('defaults: lock after 1 min, hide from screenshots, dark', async () => {
  const db = await vaultDb();
  expect(await readPrefs(db)).toEqual(DEFAULT_PREFS);
  expect(DEFAULT_PREFS).toEqual({
    lockDelayMs: 60_000,
    hideScreens: true,
    appearance: 'dark',
  });
});

test('saved choices are read back; a bad stored value falls back to the default', async () => {
  const db = await vaultDb();
  await savePref(db, 'lockDelayMs', 0);
  await savePref(db, 'appearance', 'system');
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('hideScreens', 'oops')");
  expect(await readPrefs(db)).toEqual({ lockDelayMs: 0, hideScreens: true, appearance: 'system' });
});

test('old reminder switches (now always on) are ignored', async () => {
  const db = await vaultDb();
  await db.runAsync("INSERT INTO settings (key, value) VALUES ('remindBills', 'false')");
  expect(await readPrefs(db)).toEqual(DEFAULT_PREFS);
});
