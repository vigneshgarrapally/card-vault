import {
  brandCode,
  builtinBrandId,
  GIFT_BRAND_CATALOG,
  GIFT_CATEGORIES,
} from '@/data/gift-brand-catalog';
import {
  brandIdFor,
  brandOptions,
  brandsSummary,
  deleteGiftBrand,
  listGiftBrands,
  pickerSections,
  saveCustomBrand,
} from '@/data/gift-brands';
import { getGiftCard, markGiftUsedUp } from '@/data/gift-cards';
import { InUseError } from '@/data/store';
import type { Db } from '@/db/types';

import { addGiftCard } from '../../test-utils/fixtures';
import { vaultDb } from '../../test-utils/node-db';

let db: Db;
beforeEach(async () => {
  db = await vaultDb();
});

test('the catalog: 70 brands in 7 categories, unique names, ids and tile codes', () => {
  expect(GIFT_BRAND_CATALOG).toHaveLength(70);
  expect(new Set(GIFT_BRAND_CATALOG.map((b) => b.category)).size).toBe(7);
  expect(new Set(GIFT_BRAND_CATALOG.map((b) => b.name.toLowerCase())).size).toBe(70);
  expect(new Set(GIFT_BRAND_CATALOG.map((b) => builtinBrandId(b.name))).size).toBe(70);
  expect(new Set(GIFT_BRAND_CATALOG.map((b) => b.code)).size).toBe(70);
  expect(GIFT_BRAND_CATALOG.filter((b) => b.name.startsWith('Amazon'))).toHaveLength(5);
  expect(GIFT_CATEGORIES.map((c) => c.label)).toContain('Other');
});

test('tile codes: built-in ones fixed, custom ones from initials or the first letters', () => {
  expect(brandCode('tanishq')).toBe('TNQ');
  expect(brandCode('Lulu Mall')).toBe('LM');
  expect(brandCode('Big Bazaar Fresh Store')).toBe('BBF');
  expect(brandCode('Croissant')).toBe('CRO');
});

test('brandIdFor: a catalog name gives the built-in brand, others one custom brand per name', async () => {
  expect(await brandIdFor(db, ' AMAZON pay')).toBe('gb-amazon-pay');
  expect(await brandIdFor(db, 'Amazon Pay')).toBe('gb-amazon-pay');
  const lulu = await brandIdFor(db, 'Lulu Mall', 'home');
  expect(await brandIdFor(db, 'lulu mall')).toBe(lulu);
  expect(await listGiftBrands(db)).toMatchObject([
    { id: 'gb-amazon-pay', name: 'Amazon Pay', category: 'marketplaces', builtin: 1 },
    { id: lulu, name: 'Lulu Mall', category: 'home', builtin: 0 },
  ]);
});

test('saving a gift card stores the brand id and keeps the brand text as its name', async () => {
  const id = await addGiftCard(db, { brand_id: builtinBrandId('Swiggy') });
  expect(await getGiftCard(db, id)).toMatchObject({
    brand: 'Swiggy',
    brand_id: 'gb-swiggy',
    brand_category: 'food',
  });
});

test('counts and recent use per brand; archived cards count as using it', async () => {
  const tanishq = builtinBrandId('Tanishq');
  await addGiftCard(db, { brand_id: tanishq });
  await addGiftCard(db, { brand_id: tanishq });
  await markGiftUsedUp(db, await addGiftCard(db, { brand: 'Swiggy' }));
  const lulu = await brandIdFor(db, 'Lulu Mall');
  const brands = await listGiftBrands(db);
  expect(brands.map((b) => [b.name, b.cards, b.total])).toEqual([
    ['Lulu Mall', 0, 0],
    ['Swiggy', 0, 1],
    ['Tanishq', 2, 2],
  ]);
  expect(brandsSummary(brands)).toBe('2 in use · 1 custom');
  expect(brandsSummary([])).toBe('None yet');
  // Recent: brands with gift cards, newest first.
  const sections = pickerSections(brandOptions(brands), brands, '');
  expect(sections[0]).toMatchObject({ title: 'Recent' });
  expect(sections[0]?.options.map((o) => o.name)).toEqual(['Swiggy', 'Tanishq']);
  expect(lulu).toBeTruthy();
});

test('picker: Recent, then every category in order; a custom brand under its category or Other', async () => {
  await brandIdFor(db, 'Lulu Mall');
  await brandIdFor(db, 'Corner Bakery', 'food');
  const brands = await listGiftBrands(db);
  const sections = pickerSections(brandOptions(brands), brands, '');
  expect(sections.map((s) => s.title)).toEqual(GIFT_CATEGORIES.map((c) => c.label));
  expect(sections[0]?.options[0]).toMatchObject({ name: 'Amazon', code: 'AMZ', color: '#3A3F1F' });
  expect(sections.find((s) => s.title === 'Food & grocery')?.options.at(-1)?.name).toBe(
    'Corner Bakery',
  );
  expect(sections.at(-1)?.options.map((o) => o.name)).toEqual(['Lulu Mall']);
  expect(brandOptions(brands)).toHaveLength(72);
});

test('picker search: any part of the name, any case; no Recent while searching', async () => {
  await addGiftCard(db, { brand: 'Amazon' });
  const brands = await listGiftBrands(db);
  const sections = pickerSections(brandOptions(brands), brands, ' AMAZON ');
  expect(sections).toEqual([
    {
      title: 'Marketplaces',
      options: expect.arrayContaining([expect.objectContaining({ name: 'Amazon Gold' })]) as [],
    },
  ]);
  expect(sections[0]?.options).toHaveLength(5);
  expect(pickerSections(brandOptions(brands), brands, 'zzz')).toEqual([]);
});

test('a custom brand can be renamed (its gift cards follow) and given a category', async () => {
  const id = await brandIdFor(db, 'Lulu Mall');
  const card = await addGiftCard(db, { brand_id: id });
  await saveCustomBrand(db, { name: ' Lulu Hypermarket ', category: 'food' }, id);
  expect(await getGiftCard(db, card)).toMatchObject({
    brand: 'Lulu Hypermarket',
    brand_category: 'food',
  });
});

test('built-in brands are locked; a custom name can’t copy a built-in or another brand', async () => {
  const lulu = await brandIdFor(db, 'Lulu Mall');
  await brandIdFor(db, 'Corner Bakery');
  await expect(saveCustomBrand(db, { name: 'X', category: null }, 'gb-tanishq')).rejects.toThrow(
    'Built-in brands keep their name.',
  );
  await expect(saveCustomBrand(db, { name: 'tanishq', category: null }, lulu)).rejects.toThrow(
    'Tanishq is in the built-in list: pick it there.',
  );
  await expect(
    saveCustomBrand(db, { name: 'corner bakery', category: null }, lulu),
  ).rejects.toThrow('You already have a brand named Corner Bakery.');
  await expect(saveCustomBrand(db, { name: ' ', category: null }, lulu)).rejects.toThrow(
    'Add the brand’s name.',
  );
  // Same name, other case: allowed (it's a rename of itself).
  await saveCustomBrand(db, { name: 'LULU MALL', category: null }, lulu);
  expect((await listGiftBrands(db)).find((b) => b.id === lulu)?.name).toBe('LULU MALL');
});

test('adding a custom brand by a built-in name gives the built-in one', async () => {
  expect(await saveCustomBrand(db, { name: 'zomato', category: 'other' })).toBe('gb-zomato');
});

test('deleting a custom brand is blocked while any gift card uses it, archived ones included', async () => {
  const lulu = await brandIdFor(db, 'Lulu Mall');
  const card = await addGiftCard(db, { brand_id: lulu });
  await markGiftUsedUp(db, card);
  const blocked = deleteGiftBrand(db, lulu);
  await expect(blocked).rejects.toBeInstanceOf(InUseError);
  await expect(deleteGiftBrand(db, lulu)).rejects.toThrow(
    'Lulu Mall can’t be deleted: 1 gift card uses it, archived ones included. Move or delete it first.',
  );
  await db.runAsync('DELETE FROM gift_cards');
  await deleteGiftBrand(db, lulu);
  expect(await listGiftBrands(db)).toEqual([]);
  await expect(deleteGiftBrand(db, 'gb-tanishq')).rejects.toThrow(
    'Built-in brands can’t be deleted.',
  );
});
