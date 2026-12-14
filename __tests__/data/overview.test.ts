import type { Account } from '@/data/accounts';
import type { BillPayment } from '@/data/bill-payments';
import type { CardSummary } from '@/data/cards';
import type { GiftCard } from '@/data/gift-cards';
import { buildOverview, type OverviewRow } from '@/data/overview';
import type { Person } from '@/data/people';

const today = new Date(2026, 11, 13, 10); // Sunday 13 Dec 2026, 10:00
const people: Person[] = [
  { id: 'self', name: 'Self', is_self: 1, sort_order: 0 },
  { id: 'fa', name: 'Father', is_self: 0, sort_order: 1 },
];
const account = (o: Partial<Account>): Account => ({
  id: 'a1',
  bank_id: 'hdfc',
  person_id: 'self',
  holder_name: null,
  type: 'savings',
  last4: '4521',
  ifsc: null,
  upi_id: null,
  branch: null,
  nominee: null,
  has_notes: 0,
  customer_id_end: null,
  archived_at: null,
  ...o,
});
const card = (o: Partial<CardSummary>): CardSummary => ({
  id: 'c1',
  bank_id: 'hdfc',
  person_id: 'self',
  kind: 'credit',
  name: 'Infinia',
  nickname: null,
  last4: '0830',
  network: 'visa',
  expiry_month: 3,
  expiry_year: 2029,
  due_day: 18,
  linked_account_id: null,
  primary_card_id: null,
  is_addon: 0,
  variant: null,
  has_cvv: 0,
  archived_at: null,
  track_bill_paid: 1,
  paid_dues: null,
  created_at: '2026-01-01T00:00:00.000Z',
  ...o,
});
const gift = (o: Partial<GiftCard>): GiftCard => ({
  id: 'g1',
  person_id: 'self',
  owner: 'Self',
  brand: 'Tanishq',
  // Linked by name, as migration 11 does: 'tanishq ' and 'Tanishq' are one brand.
  brand_id: `gb-${(o.brand ?? 'Tanishq').trim().toLowerCase()}`,
  brand_category: 'beauty',
  number: '7012334590814471',
  has_pin: 0,
  balance_paise: 1_334_500,
  value_paise: null,
  expiry_date: null,
  notes: null,
  used_up_at: null,
  archived_at: null,
  created_at: '2026-01-01T00:00:00.000Z',
  ...o,
});
const paid = (card_id: string, due_date: string, markedDay = due_date): BillPayment => ({
  card_id,
  due_date,
  marked_at: new Date(`${markedDay}T12:00:00`).toISOString(),
});
const text = (r: OverviewRow) => r.parts.map((p) => p.text).join(' · ');

const cards = [
  card({ id: 'magnus', name: 'Magnus', last4: '7310', person_id: 'fa', due_day: 5 }),
  card({ id: 'regalia', name: 'Regalia Gold', last4: '1111', due_day: 15 }),
  card({ id: 'amazon', name: 'Amazon Pay', last4: '1004', bank_id: 'icici', due_day: 22 }),
  card({ id: 'infinia', due_day: 18 }),
  card({ id: 'off', name: 'Untracked', last4: '9999', track_bill_paid: 0, due_day: 20 }),
  card({ id: 'addon', name: 'Add-on', primary_card_id: 'infinia', is_addon: 1, due_day: null }),
  card({
    id: 'debit',
    kind: 'debit',
    name: 'Debit',
    last4: '6620',
    person_id: 'fa',
    due_day: null,
    expiry_month: 12,
    expiry_year: 2026,
    track_bill_paid: 0,
  }),
];
const payments = [
  ...['magnus', 'regalia', 'amazon', 'infinia'].map((id) =>
    paid(
      id,
      `2026-11-${id === 'magnus' ? '05' : id === 'regalia' ? '15' : id === 'amazon' ? '22' : '18'}`,
    ),
  ),
  paid('infinia', '2026-12-18', '2026-12-10'),
];
const gifts = [
  gift({ id: 'tan', expiry_date: '2026-12-26' }),
  gift({
    id: 'swg',
    brand: 'Swiggy',
    number: '2210',
    balance_paise: 99_500,
    expiry_date: '2027-01-01',
  }),
  gift({
    id: 'myn',
    brand: 'Myntra',
    number: '8812',
    owner: 'Father',
    balance_paise: 120_000,
    expiry_date: '2026-11-30',
  }),
  gift({ id: 'old', brand: 'tanishq ', number: null, balance_paise: 0, expiry_date: '2026-11-01' }),
  gift({
    id: 'far',
    brand: 'Croma',
    number: '0193',
    balance_paise: 60_000,
    expiry_date: '2027-06-01',
  }),
];
const o = buildOverview({
  people,
  accounts: [account({}), account({ id: 'a2', bank_id: 'sbi' })],
  cards,
  gifts,
  payments,
  today,
});

test('numbers: banks in use, accounts, credit and debit cards, gift card value', () => {
  expect(o.tiles).toEqual({
    banks: 3,
    accounts: 2,
    credit: 6,
    debit: 1,
    giftValue: 1_334_500 + 99_500 + 120_000 + 60_000,
    giftCards: 5,
    giftBrands: 4,
  });
});

test('this month’s bills, grouped, with Mark paid only on Overdue and Due soon', () => {
  const b = o.bills;
  expect(b.month).toBe('December');
  expect([b.paidCount, b.total]).toEqual([1, 4]);
  expect(b.overdue.map(text)).toEqual(['Father · due 5 Dec · 8 days overdue']);
  expect(b.overdue[0]?.parts.at(-1)?.tone).toBe('bad');
  expect(b.overdue[0]?.mark).toEqual({
    cardId: 'magnus',
    due: '2026-12-05',
    label: 'Mark Magnus ending 7310 paid for 5 Dec',
  });
  expect(b.dueSoon.map(text)).toEqual(['Self · due 15 Dec · in 2 days']);
  expect(b.dueSoon[0]?.mark?.due).toBe('2026-12-15');
  expect(b.upcoming.map(text)).toEqual(['Self · due 22 Dec']);
  expect(b.upcoming[0]?.mark).toBeUndefined();
  expect(b.paid.map(text)).toEqual(['Self · due 18 Dec · Paid · marked 10 Dec']);
  expect(b.paid[0]?.mark).toBeUndefined();
  expect(b.notTracked.map((r) => [r.title, text(r)])).toEqual([['Untracked', 'Self · due 20 Dec']]);
  expect(b.overdue[0]).toMatchObject({
    href: '/card/magnus',
    label: 'Magnus ending 7310, Father, due 5 Dec, 8 days overdue',
  });
  expect(b.nextDue).toBeNull();
});

test('all paid: the next due date after this month', () => {
  const all = buildOverview({
    people,
    accounts: [],
    cards: [
      card({ id: 'infinia', due_day: 18 }),
      card({ id: 'magnus', name: 'Magnus', last4: '7310', due_day: 9 }),
    ],
    gifts: [],
    payments: [
      paid('infinia', '2026-11-18'),
      paid('infinia', '2026-12-18'),
      paid('magnus', '2026-11-09'),
      paid('magnus', '2026-12-09'),
    ],
    today,
  });
  expect([all.bills.paidCount, all.bills.total]).toEqual([2, 2]);
  expect(all.bills.nextDue).toBe('Magnus ••7310 on 9 Jan');
  expect(all.expiring).toEqual([]);
  expect(all.expired).toEqual({ rows: [], total: 0 });
});

test('expiring within 30 days: gift cards and cards, soonest first; expired gift cards with balance', () => {
  expect(o.expiring.map((r) => [r.title, r.last4, text(r)])).toEqual([
    ['Tanishq', '4471', '₹13,345 · 13 days left · Self'],
    ['Debit', '6620', 'Father · expires end of Dec'],
    ['Swiggy', '2210', '₹995 · 19 days left · Self'],
  ]);
  expect(o.expiring[0]?.href).toBe('/gift/tan');
  expect(o.expiring[1]).toMatchObject({ href: '/card/debit', kind: 'debit' });
  expect(o.expired.rows.map(text)).toEqual(['₹1,200 · expired 30 Nov · Father']);
  expect(o.expired.total).toBe(120_000);
});
