import { adoptHsbc } from '@/db/hsbc-sql';

const bank = (id: string, name: string, builtin: number, created_at = 't') => ({
  id,
  name,
  builtin,
  created_at,
  short_code: 'X',
  color: '#000000',
});

test('an old backup’s oldest HSBC-named bank becomes the built-in HSBC; ties go by id', () => {
  const out = adoptHsbc([bank('b2', 'HSBC Bank', 0), bank('b1', 'hsbc', 0), bank('b3', 'Axis', 0)]);
  expect(out.map((b) => [b.id, b.name, b.builtin, b.short_code])).toEqual([
    ['b2', 'HSBC Bank', 0, 'X'],
    ['b1', 'HSBC', 1, 'HSBC'],
    ['b3', 'Axis', 0, 'X'],
  ]);
});

test('nothing changes when there is no match, or a built-in HSBC is already there', () => {
  const none = [bank('b1', 'Axis', 0)];
  expect(adoptHsbc(none)).toBe(none);
  const already = [bank('b1', 'HSBC', 1), bank('b2', 'HSBC Bank', 0)];
  expect(adoptHsbc(already)).toBe(already);
});
