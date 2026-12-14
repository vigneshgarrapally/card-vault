import { brandTile, expiryLine, giftBanner, giftLabel, matchesGift } from '@/data/gift-view';

const today = new Date('2026-12-09T15:00:00');
const gift = (brand: string, expiry_date: string | null, balance_paise = 100_000) => ({
  id: brand,
  brand,
  owner: 'Self',
  number: '7012334590814471',
  balance_paise,
  expiry_date,
});

test('expiry line: soon without the year, later with it, past, none', () => {
  expect(expiryLine('2026-12-26', today)).toEqual({ text: 'expires 26 Dec', tone: 'soon' });
  expect(expiryLine('2027-01-08', today)).toEqual({ text: 'expires 8 Jan', tone: 'soon' });
  expect(expiryLine('2027-02-14', today)).toEqual({ text: 'expires 14 Feb 2027', tone: 'normal' });
  expect(expiryLine('2026-12-08', today)).toEqual({ text: 'expired 8 Dec 2026', tone: 'expired' });
  expect(expiryLine(null, today)).toEqual({ text: 'no expiry', tone: 'normal' });
});

test('the banner names the nearest one expiring within 30 days, and the next', () => {
  expect(
    giftBanner(
      [
        gift('Old', '2026-12-01'),
        gift('Swiggy', '2027-01-01', 99_500),
        gift('Tanishq', '2026-12-26', 1_334_500),
        gift('Myntra', '2027-02-14'),
        gift('BMS', null),
      ],
      today,
    ),
  ).toEqual({
    id: 'Tanishq',
    title: 'Tanishq ••4471 · ₹13,345 expires in 17 days',
    sub: '26 Dec · Self · Swiggy also expires 1 Jan',
  });
  expect(giftBanner([gift('A', '2026-12-09')], today)?.title).toBe(
    'A ••4471 · ₹1,000 expires today',
  );
  expect(giftBanner([gift('A', '2026-12-10')], today)?.sub).toBe('10 Dec · Self');
  expect(giftBanner([gift('A', '2026-12-10')], today)?.title).toBe(
    'A ••4471 · ₹1,000 expires tomorrow',
  );
  expect(giftBanner([gift('A', '2027-01-09'), gift('B', null)], today)).toBeNull();
});

test('brand tile: the brand’s code on its category’s colour', () => {
  expect(brandTile('Amazon Pay', 'marketplaces')).toEqual({ code: 'APY', color: '#3A3F1F' });
  expect(brandTile('h&m', 'fashion')).toEqual({ code: 'HM', color: '#7A2E5A' });
  expect(brandTile('Lulu Mall', null)).toEqual({ code: 'LM', color: '#3A3F45' });
});

test('label with the last 4, and search by brand or person', () => {
  expect(giftLabel(gift('Amazon', null))).toBe('Amazon ••4471');
  expect(giftLabel({ brand: 'Amazon', number: null })).toBe('Amazon');
  expect(matchesGift(gift('Amazon', null), ' amaz ')).toBe(true);
  expect(matchesGift(gift('Amazon', null), 'self')).toBe(true);
  expect(matchesGift(gift('Amazon', null), 'tanishq')).toBe(false);
  expect(matchesGift(gift('Amazon', null), '')).toBe(true);
});

test('search matches the last 4 too', () => {
  expect(matchesGift(gift('Amazon', null), '4471')).toBe(true);
  expect(matchesGift(gift('Amazon', null), '0814')).toBe(false);
  expect(matchesGift({ ...gift('Amazon', null), number: null }, '4471')).toBe(false);
});
