import type { Account } from './accounts';
import type { CardSummary } from './cards';
import type { Person } from './people';

type Item = Account | CardSummary;

export interface PlacedSection {
  personId: string;
  /** Person heading; only when the bank has more than one person's rows. */
  heading: string | null;
  /** Top-level rows, each with the shown cards that sit under it (indented). */
  items: { item: Item; children: CardSummary[] }[];
}

/**
 * Orders one bank's (already filtered and sorted) rows: per person (Self first, then people
 * order), their accounts each followed by linked debit cards, then credit cards each followed
 * by their add-ons (whoever holds them), then debit cards and add-ons whose parent isn't shown.
 */
export function placeBankItems(
  accs: Account[],
  crds: CardSummary[],
  people: Person[],
): PlacedSection[] {
  const shown = new Set<string>([...accs, ...crds].map((x) => x.id));
  const parentId = (c: CardSummary) => {
    const p = c.primary_card_id ?? c.linked_account_id;
    return p !== null && shown.has(p) ? p : null;
  };
  const addon = (c: CardSummary) => Boolean(c.is_addon) || c.primary_card_id !== null;
  const rank = new Map(people.map((p) => [p.id, p.is_self ? -1 : p.sort_order]));
  const name = new Map(people.map((p) => [p.id, p.name]));
  const owners = [...new Set([...accs, ...crds].map((x) => x.person_id))].sort(
    (a, b) => (rank.get(a) ?? Infinity) - (rank.get(b) ?? Infinity),
  );
  const top = (pid: string): Item[] => {
    const mine = crds.filter((c) => c.person_id === pid);
    return [
      ...accs.filter((a) => a.person_id === pid),
      ...mine.filter((c) => c.kind === 'credit' && !addon(c)),
      ...mine.filter((c) => (c.kind === 'debit' || addon(c)) && parentId(c) === null),
    ];
  };
  const sections = owners.map((pid) => ({ pid, items: top(pid) })).filter((s) => s.items.length);
  const split = sections.length > 1;
  return sections.map(({ pid, items }) => ({
    personId: pid,
    heading: split ? (name.get(pid) ?? '') : null,
    items: items.map((item) => ({ item, children: crds.filter((c) => parentId(c) === item.id) })),
  }));
}
