export const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export const digitsOnly = (s: string) => s.replace(/[\s-]/g, '');

export function luhnValid(number: string): boolean {
  if (!/^\d{12,19}$/.test(number)) return false;
  let sum = 0;
  for (let i = 0; i < number.length; i++) {
    let n = Number(number[number.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

export type Network = 'visa' | 'mastercard' | 'amex' | 'rupay' | 'diners' | 'discover' | 'other';

export const NETWORK_LABEL: Record<Network, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'Amex',
  rupay: 'RuPay',
  diners: 'Diners Club',
  discover: 'Discover',
  other: 'Card',
};

const inRange = (s: string, len: number, lo: number, hi: number) => {
  const n = Number(s.slice(0, len));
  return s.length >= len && n >= lo && n <= hi;
};

/** Network from the first digits (IIN). RuPay ranges are the common Indian ones. */
export function cardNetwork(number: string): Network {
  if (number.startsWith('4')) return 'visa';
  if (inRange(number, 2, 51, 55) || inRange(number, 4, 2221, 2720)) return 'mastercard';
  if (/^3[47]/.test(number)) return 'amex';
  if (/^(60|65|81|82|508)/.test(number) && !number.startsWith('6011')) return 'rupay';
  if (/^(36|38|30[0-5])/.test(number)) return 'diners';
  if (number.startsWith('6011') || inRange(number, 3, 644, 649)) return 'discover';
  return 'other';
}

export function formatCardNumber(number: string): string {
  if (number.length === 15 && /^3[47]/.test(number)) {
    return `${number.slice(0, 4)} ${number.slice(4, 10)} ${number.slice(10)}`;
  }
  return number.replace(/(.{4})(?=.)/g, '$1 ');
}

/** "MM/YY" (spaces, slash optional) → month and four-digit year. */
export function parseExpiry(s: string): { month: number; year: number } | null {
  const m = /^(\d{1,2})\s*\/?\s*(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const month = Number(m[1]);
  if (month < 1 || month > 12) return null;
  return { month, year: 2000 + Number(m[2]) };
}

export const formatExpiry = (month: number, year: number) =>
  `${String(month).padStart(2, '0')}/${String(year % 100).padStart(2, '0')}`;

/** A card is valid through the last day of its expiry month. */
export const isExpired = (month: number, year: number, today: Date) =>
  year * 12 + month < today.getFullYear() * 12 + today.getMonth() + 1;
