import { expiryLine, type ExpiryTone } from './gift-view';

interface Gift {
  person_id: string;
  brand: string;
  brand_id: string;
  brand_category: string | null;
  balance_paise: number;
  value_paise: number | null;
  expiry_date: string | null;
}

export interface GiftGroup<G extends Gift> {
  key: string;
  brand: string;
  category: string | null;
  /** Soonest expiry first, no expiry last. */
  gifts: G[];
  total: number;
  /** "next expires 26 Dec" for the soonest card not yet expired; null when none. */
  next: { text: string; tone: ExpiryTone } | null;
  /** For "Add another <brand>". */
  prefill: { brand_id: string; person_id: string; value_paise: number | null };
}

// ISO dates sort as text; no expiry sorts last.
const expiryKey = (g: Gift) => g.expiry_date ?? '9999';

/** Gift cards grouped by brand; groups by their soonest expiry. */
export function groupGifts<G extends Gift>(gifts: readonly G[], today: Date): GiftGroup<G>[] {
  const byBrand = new Map<string, { first: G; list: G[] }>();
  for (const g of [...gifts].sort((a, b) => expiryKey(a).localeCompare(expiryKey(b)))) {
    const key = g.brand_id;
    const group = byBrand.get(key);
    if (group) group.list.push(g);
    else byBrand.set(key, { first: g, list: [g] });
  }
  return [...byBrand].map(([key, { first, list }]) => {
    const upcoming = list
      .map((g) => expiryLine(g.expiry_date, today))
      .find((e) => e.text.startsWith('expires'));
    const counts = new Map<string, number>();
    for (const g of list) counts.set(g.person_id, (counts.get(g.person_id) ?? 0) + 1);
    const owner = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
    const values = new Set(list.map((g) => g.value_paise));
    return {
      key,
      brand: first.brand.trim(),
      category: first.brand_category,
      gifts: list,
      total: list.reduce((sum, g) => sum + g.balance_paise, 0),
      next: upcoming ? { text: `next ${upcoming.text}`, tone: upcoming.tone } : null,
      prefill: {
        brand_id: key,
        person_id: owner,
        value_paise: values.size === 1 ? first.value_paise : null,
      },
    };
  });
}
