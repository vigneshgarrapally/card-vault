import { formatCardNumber, formatExpiry } from './validation';

const lines = (pairs: [string, string | null][]) =>
  pairs
    .filter((p): p is [string, string] => Boolean(p[1]))
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');

/** "Copy all" on a card page. The CVV is secret: pass it only after a fresh check. */
export const cardCopyText = (c: {
  name: string;
  bank: string;
  name_on_card: string | null;
  number: string;
  expiry_month: number;
  expiry_year: number;
  cvv?: string | null;
}) =>
  lines([
    ['Card', c.name],
    ['Bank', c.bank],
    ['Name on card', c.name_on_card],
    ['Number', formatCardNumber(c.number)],
    ['Expiry', formatExpiry(c.expiry_month, c.expiry_year)],
    ['CVV', c.cvv ?? null],
  ]);

/**
 * "Copy all" on an account page: what someone sending money needs, never the family owner.
 * The number is secret, so call after a fresh check.
 */
export const accountCopyText = (a: {
  holder_name: string | null;
  number: string;
  ifsc: string | null;
  branch: string | null;
  upi_id: string | null;
}) =>
  lines([
    ['Account holder', a.holder_name],
    ['Account number', a.number],
    ['IFSC', a.ifsc],
    ['Branch', a.branch],
    ['UPI ID', a.upi_id],
  ]);
