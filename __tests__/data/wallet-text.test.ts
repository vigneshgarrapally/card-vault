import type { CardSummary } from '@/data/cards';
import { cardStatus, initials } from '@/data/wallet-text';

const today = new Date(2026, 11, 12); // 12 Dec 2026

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
  due_day: null,
  linked_account_id: null,
  primary_card_id: null,
  is_addon: 0,
  variant: null,
  has_cvv: 0,
  archived_at: null,
  track_bill_paid: 1,
  paid_dues: null,
  created_at: '2026-12-12T08:00:00', // tracked from today: no earlier bill is overdue
  ...o,
});

describe('initials', () => {
  test('one letter per person, upper case', () => {
    expect(initials(['Self', 'brother', 'Father'])).toEqual(['S', 'B', 'F']);
  });
  test('at most 3, then +N', () => {
    expect(initials(['Self', 'Brother', 'Father', 'Mother', 'Sister'])).toEqual([
      'S',
      'B',
      'F',
      '+2',
    ]);
  });
  test('none for nobody', () => {
    expect(initials([])).toEqual([]);
  });
});

describe('cardStatus', () => {
  test('bill due within 7 days is a warning; spoken with the full month', () => {
    expect(cardStatus(card({ due_day: 15 }), today)).toEqual({
      text: 'Bill due 15 Dec',
      spoken: 'bill due 15 December',
      tone: 'warn',
    });
    expect(cardStatus(card({ due_day: 19 }), today)?.tone).toBe('warn'); // 7 days
  });
  test('bill due more than 7 days away is plain', () => {
    expect(cardStatus(card({ due_day: 20 }), today)).toEqual({
      text: 'Bill due 20 Dec',
      spoken: 'bill due 20 December',
      tone: null,
    });
    expect(cardStatus(card({ due_day: 2 }), today)?.text).toBe('Bill due 2 Jan');
  });
  test('a paid bill reads Paid', () => {
    expect(cardStatus(card({ due_day: 15, paid_dues: '2026-12-15' }), today)).toEqual({
      text: 'Paid',
      spoken: 'bill paid',
      tone: null,
    });
  });
  test('paid only counts when tracking is on', () => {
    const c = card({ due_day: 15, paid_dues: '2026-12-15', track_bill_paid: 0 });
    expect(cardStatus(c, today)?.text).toBe('Bill due 15 Dec');
  });
  test('expiring within 30 days, then expired', () => {
    expect(cardStatus(card({ kind: 'debit', expiry_month: 12, expiry_year: 2026 }), today)).toEqual(
      { text: 'Expires Dec 26', spoken: 'expires December 2026', tone: null },
    );
    expect(cardStatus(card({ expiry_month: 11, expiry_year: 2026, due_day: 15 }), today)).toEqual({
      text: 'Expired',
      spoken: 'expired',
      tone: 'bad',
    });
  });
  test('an urgent bill wins over an expiry soon', () => {
    const c = card({ due_day: 15, expiry_month: 12, expiry_year: 2026 });
    expect(cardStatus(c, today)?.text).toBe('Bill due 15 Dec');
  });
  test('tracking off: the next due date, always muted', () => {
    expect(cardStatus(card({ due_day: 15, track_bill_paid: 0 }), today)).toEqual({
      text: 'Bill due 15 Dec',
      spoken: 'bill due 15 December',
      tone: null,
    });
    const old = card({ due_day: 5, track_bill_paid: 0, created_at: '2026-01-01T08:00:00' });
    expect(cardStatus(old, today)).toMatchObject({ text: 'Bill due 5 Jan', tone: null });
  });
  test('a tracked bill past its due date and not marked paid is overdue', () => {
    const c = card({ due_day: 5, created_at: '2026-11-20T08:00:00' });
    expect(cardStatus(c, today)).toEqual({
      text: 'Overdue · was due 5 Dec',
      spoken: 'bill overdue, was due 5 December',
      tone: 'bad',
    });
    // Marked paid: the next bill, muted.
    expect(cardStatus({ ...c, paid_dues: '2026-12-05' }, today)).toMatchObject({
      text: 'Bill due 5 Jan',
      tone: null,
    });
    // Still overdue: last month's bill, not marked, with this month's marked.
    const both = card({ due_day: 5, created_at: '2026-10-20T08:00:00', paid_dues: '2026-12-05' });
    expect(cardStatus(both, today)?.text).toBe('Overdue · was due 5 Nov');
  });
  test('an overdue bill wins over a bill due soon and an expiry soon', () => {
    const c = card({
      due_day: 10,
      created_at: '2026-11-20T08:00:00',
      expiry_month: 12,
      expiry_year: 2026,
    });
    expect(cardStatus(c, today)?.tone).toBe('bad');
  });
  test('an add-on has no bill line of its own (its primary carries it)', () => {
    expect(
      cardStatus(card({ primary_card_id: 'p', is_addon: 1, track_bill_paid: 0 }), today),
    ).toBeNull();
  });
  test('nothing to say: no second line', () => {
    expect(cardStatus(card({}), today)).toBeNull();
    expect(cardStatus(card({ kind: 'debit' }), today)).toBeNull();
  });
});
