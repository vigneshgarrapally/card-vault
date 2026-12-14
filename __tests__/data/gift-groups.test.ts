import { groupGifts } from '@/data/gift-groups';

const today = new Date('2026-12-09T15:00:00');
let n = 0;
const gift = (
  brand: string,
  expiry_date: string | null,
  o: Partial<{ person_id: string; balance_paise: number; value_paise: number | null }> = {},
) => {
  n += 1;
  return {
    id: `g${String(n)}`,
    brand,
    brand_id: brand.trim().toLowerCase(),
    brand_category: null,
    owner: o.person_id === 'dad' ? 'Father' : 'Self',
    person_id: 'self',
    number: `70123345908${String(10000 + n)}`,
    balance_paise: 100_000,
    value_paise: 100_000,
    expiry_date,
    ...o,
  };
};

test('one group per brand id, soonest expiry first, no expiry last', () => {
  const groups = groupGifts(
    [
      gift('Swiggy', '2027-01-01'),
      gift('Tanishq', null),
      gift(' tanishq ', '2027-02-03', { person_id: 'dad' }),
      gift('Tanishq', '2026-12-26', { balance_paise: 1_334_500 }),
      gift('BookMyShow', null),
    ],
    today,
  );
  expect(groups.map((g) => [g.brand, g.gifts.length])).toEqual([
    ['Tanishq', 3],
    ['Swiggy', 1],
    ['BookMyShow', 1],
  ]);
  const [tanishq] = groups;
  expect(tanishq?.gifts.map((g) => g.expiry_date)).toEqual(['2026-12-26', '2027-02-03', null]);
  expect(tanishq?.total).toBe(1_534_500);
  expect(tanishq?.next).toEqual({ text: 'next expires 26 Dec', tone: 'soon' });
});

test('next expiry skips expired cards and is null when none expire', () => {
  const [g] = groupGifts(
    [gift('Croma', '2026-12-01'), gift('Croma', '2027-06-10'), gift('Croma', null)],
    today,
  );
  expect(g?.next).toEqual({ text: 'next expires 10 Jun 2027', tone: 'normal' });
  expect(groupGifts([gift('BMS', null), gift('BMS', null)], today)[0]?.next).toBeNull();
});

test('prefill: brand, most common owner, original value only when all share one', () => {
  const [g] = groupGifts(
    [
      gift('Tanishq', '2026-12-26'),
      gift('Tanishq', '2027-01-26', { person_id: 'dad' }),
      gift('Tanishq', '2027-02-26', { person_id: 'dad' }),
    ],
    today,
  );
  expect(g?.prefill).toEqual({ brand_id: 'tanishq', person_id: 'dad', value_paise: 100_000 });
  const [mixed] = groupGifts(
    [gift('Amazon', null), gift('Amazon', null, { value_paise: 50_000 })],
    today,
  );
  expect(mixed?.prefill).toEqual({ brand_id: 'amazon', person_id: 'self', value_paise: null });
  const [none] = groupGifts([gift('Amazon', null, { value_paise: null })], today);
  expect(none?.prefill.value_paise).toBeNull();
});
