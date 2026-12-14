import {
  cardNetwork,
  digitsOnly,
  formatCardNumber,
  isExpired,
  IFSC,
  luhnValid,
  parseExpiry,
} from '@/data/validation';

describe('luhnValid', () => {
  test.each(['4111111111111111', '5555555555554444', '378282246310005', '6011111111111117'])(
    '%s passes',
    (n) => {
      expect(luhnValid(n)).toBe(true);
    },
  );
  test.each(['4111111111111112', '1234567812345678', '41111', '', '4111 1111 1111 1111'])(
    '%j fails',
    (n) => {
      expect(luhnValid(n)).toBe(false);
    },
  );
});

test('digitsOnly drops spaces and dashes', () => {
  expect(digitsOnly(' 4111-1111 1111 1111 ')).toBe('4111111111111111');
});

test.each([
  ['4111111111111111', 'visa'],
  ['5555555555554444', 'mastercard'],
  ['2221000000000009', 'mastercard'],
  ['378282246310005', 'amex'],
  ['6522000000000000', 'rupay'],
  ['6083000000000000', 'rupay'],
  ['8100000000000000', 'rupay'],
  ['5085000000000000', 'rupay'],
  ['36000000000000', 'diners'],
  ['6011111111111117', 'discover'],
  ['9999000000000000', 'other'],
])('cardNetwork(%s) is %s', (n, network) => {
  expect(cardNetwork(n)).toBe(network);
});

test('formatCardNumber groups by four, Amex 4-6-5', () => {
  expect(formatCardNumber('4111111111111111')).toBe('4111 1111 1111 1111');
  expect(formatCardNumber('378282246310005')).toBe('3782 822463 10005');
});

describe('parseExpiry', () => {
  test.each([
    ['03/29', { month: 3, year: 2029 }],
    ['3/29', { month: 3, year: 2029 }],
    ['12 / 30', { month: 12, year: 2030 }],
    ['0329', { month: 3, year: 2029 }],
  ])('%s', (s, want) => {
    expect(parseExpiry(s)).toEqual(want);
  });
  test.each(['13/29', '00/29', '3/2029x', 'ab/cd', ''])('%j is not an expiry', (s) => {
    expect(parseExpiry(s)).toBeNull();
  });
});

test('isExpired: a card works through the last day of its expiry month', () => {
  const today = new Date(2026, 11, 5); // 5 Dec 2026
  expect(isExpired(12, 2026, today)).toBe(false);
  expect(isExpired(11, 2026, today)).toBe(true);
  expect(isExpired(1, 2027, today)).toBe(false);
  expect(isExpired(12, 2025, today)).toBe(true);
});

test('IFSC pattern', () => {
  expect(IFSC.test('HDFC0001234')).toBe(true);
  expect(IFSC.test('SBIN0ABC123')).toBe(true);
  expect(IFSC.test('HDFC1001234')).toBe(false);
  expect(IFSC.test('hdfc0001234')).toBe(false);
  expect(IFSC.test('HDFC000123')).toBe(false);
});
