import { formatRupees } from '@/data/money';

test.each([
  [100_000_000, '₹10,00,000'],
  [5_000_050, '₹50,000.5'],
  [0, '₹0'],
  [12_345_678_900, '₹12,34,56,789'],
])('formatRupees(%i) = %s', (paise, s) => {
  expect(formatRupees(paise)).toBe(s);
});
