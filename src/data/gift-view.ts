import { brandCode, categoryOf } from './gift-brand-catalog';
import { daysBetween, formatDate, formatDayMonth, fromIsoDate } from './dates';
import { formatRupees } from './money';

/** The banner looks this many days ahead (design 12). */
export const SOON_DAYS = 30;

interface Gift {
  id: string;
  brand: string;
  owner: string;
  number: string | null;
  balance_paise: number;
  expiry_date: string | null;
}

/** "Amazon ••4410", or the brand alone when there's no number. */
export const giftLabel = (g: { brand: string; number: string | null }) =>
  g.number ? `${g.brand} ••${g.number.slice(-4)}` : g.brand;

const daysLeft = (iso: string, today: Date) => daysBetween(today, fromIsoDate(iso));

export type ExpiryTone = 'normal' | 'soon' | 'expired';

/** The list's expiry text: the year only when it's more than 30 days away. */
export function expiryLine(iso: string | null, today: Date): { text: string; tone: ExpiryTone } {
  if (!iso) return { text: 'no expiry', tone: 'normal' };
  const d = fromIsoDate(iso);
  const days = daysLeft(iso, today);
  if (days < 0) return { text: `expired ${formatDate(d)}`, tone: 'expired' };
  if (days <= SOON_DAYS) return { text: `expires ${formatDayMonth(d)}`, tone: 'soon' };
  return { text: `expires ${formatDate(d)}`, tone: 'normal' };
}

const inDays = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${String(n)} days`);

/** The nearest gift card expiring within 30 days (and a mention of the next one), or null. */
export function giftBanner(gifts: readonly Gift[], today: Date) {
  const soon = gifts
    .filter((g): g is Gift & { expiry_date: string } => {
      if (!g.expiry_date) return false;
      const n = daysLeft(g.expiry_date, today);
      return n >= 0 && n <= SOON_DAYS;
    })
    .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
  const [first, next] = soon;
  if (!first) return null;
  const when = formatDayMonth(fromIsoDate(first.expiry_date));
  return {
    id: first.id,
    title: `${giftLabel(first)} · ${formatRupees(first.balance_paise)} expires ${inDays(daysLeft(first.expiry_date, today))}`,
    sub: [
      when,
      first.owner,
      next ? `${next.brand} also expires ${formatDayMonth(fromIsoDate(next.expiry_date))}` : null,
    ]
      .filter(Boolean)
      .join(' · '),
  };
}

/** Our own tile (design 12e), for brands without a logo: the brand's code on its category's colour. */
export const brandTile = (brand: string, category: string | null) => ({
  code: brandCode(brand),
  color: categoryOf(category).color,
});

/** Search looks at brand, person and the last 4. */
export function matchesGift(g: Gift, query: string) {
  const q = query.trim().toLowerCase();
  return (
    !q ||
    g.brand.toLowerCase().includes(q) ||
    g.owner.toLowerCase().includes(q) ||
    Boolean(g.number?.slice(-4).includes(q))
  );
}
