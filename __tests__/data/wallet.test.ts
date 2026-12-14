import type { Account } from '@/data/accounts';
import type { Bank } from '@/data/banks';
import type { CardSummary } from '@/data/cards';
import type { Person } from '@/data/people';
import {
  buildWallet,
  filterCount,
  NO_FILTERS,
  type BankGroup,
  type WalletFilters,
} from '@/data/wallet';

const today = new Date(2026, 11, 15); // 15 Dec 2026

const people: Person[] = [
  { id: 'self', name: 'Self', is_self: 1, sort_order: 0 },
  { id: 'sp', name: 'Spouse', is_self: 0, sort_order: 1 },
];
const bank = (id: string, name: string, short_code: string): Bank => ({
  id,
  name,
  short_code,
  color: '#2B4C7E',
  helpline: null,
  builtin: 0,
});
const banks = [
  bank('axis', 'Axis Bank', 'AXIS'),
  bank('hdfc', 'HDFC Bank', 'HDFC'),
  bank('sbi', 'SBI Card', 'SBI'),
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
  due_day: null,
  linked_account_id: null,
  primary_card_id: null,
  is_addon: 0,
  variant: null,
  has_cvv: 0,
  archived_at: null,
  track_bill_paid: 1,
  paid_dues: null,
  created_at: '2026-12-15T08:00:00', // tracked from today: no earlier bill is overdue
  ...o,
});

const accounts = [account({})];
const cards = [
  card({ id: 'infinia', due_day: 18 }),
  card({ id: 'regalia', name: 'Regalia Gold', last4: '6112', expiry_month: 8, expiry_year: 2027 }),
  card({
    id: 'millennia',
    kind: 'debit',
    name: 'Millennia',
    last4: '2231',
    linked_account_id: 'a1',
    nickname: 'Daily',
  }),
  card({ id: 'cashback', bank_id: 'sbi', name: 'Cashback', last4: '4471', due_day: 2 }),
  card({
    id: 'magnus',
    bank_id: 'axis',
    person_id: 'sp',
    name: 'Magnus',
    last4: '4911',
    due_day: 21,
  }),
];

const build = (query = '', filters: Partial<WalletFilters> = {}) =>
  buildWallet({
    banks,
    people,
    accounts,
    cards,
    query,
    filters: { ...NO_FILTERS, ...filters },
    today,
  });

/** Every row of a group in order: [heading of its section (first row only), indented, kind, title, last4, sub]. */
const tree = (g: BankGroup | undefined) =>
  (g?.sections ?? []).flatMap((s) =>
    s.items.flatMap(({ row, children }, i) => [
      [i === 0 ? s.heading : null, false, row.kind, row.title, row.last4, row.sub],
      ...children.map((c) => [null, true, c.kind, c.title, c.last4, c.sub]),
    ]),
  );
const titles = (r: ReturnType<typeof build>) =>
  r.groups
    .flatMap((g) => g.sections.flatMap((s) => s.items.flatMap((i) => [i.row, ...i.children])))
    .map((x) => x.title);

test('groups by bank in name order; account → its debit card, then credit cards', () => {
  const { groups } = build();
  expect(groups.map((g) => g.bank.id)).toEqual(['axis', 'hdfc', 'sbi']);
  expect(tree(groups[1])).toEqual([
    [null, false, 'account', 'Savings account', '4521', null],
    // No "Linked to…" under its own account.
    [null, true, 'debit', 'Millennia', '2231', null],
    [null, false, 'credit', 'Infinia', '0830', 'Bill due 18 Dec'],
    // Nothing worth saying: no second line.
    [null, false, 'credit', 'Regalia Gold', '6112', null],
  ]);
  const first = groups[1]?.sections[0]?.items[0];
  expect(first?.row.href).toBe('/account/a1');
  expect(first?.children[0]?.href).toBe('/card/millennia');
});

test('folded bank: counts only, initials, and its label spells it out', () => {
  const { groups } = build();
  expect(groups.map((g) => [g.summary, g.initials])).toEqual([
    ['1 card', ['S']],
    ['1 account · 3 cards', ['S']],
    ['1 card', ['S']],
  ]);
  expect(groups[1]?.label).toBe('HDFC Bank, 1 account, 3 cards, Self, bill due 18 Dec');
});

test('a person chip: counts only their items, no initials, no names in the label', () => {
  const { groups } = build('', { personId: 'sp' });
  expect(groups.map((g) => [g.bank.id, g.summary, g.initials, g.label])).toEqual([
    ['axis', '1 card', [], 'Axis Bank, 1 card, bill due 21 Dec'],
  ]);
});

test('a folded bank shows its nearest bill due within 7 days', () => {
  expect(build().groups.map((g) => g.due)).toEqual([
    { text: 'Due 21 Dec', tone: 'warn' },
    { text: 'Due 18 Dec', tone: 'warn' },
    null,
  ]);
});

test('a due date more than 7 days away is not a warning', () => {
  const row = build().groups[2]?.sections[0]?.items[0]?.row;
  expect(row).toMatchObject({ sub: 'Bill due 2 Jan', tone: null });
  expect(build().groups[1]?.sections[0]?.items[1]?.row.tone).toBe('warn');
});

test('banner: the nearest credit card due within 7 days', () => {
  expect(build().banner).toEqual({
    href: '/card/infinia',
    title: 'Infinia bill due in 3 days',
    sub: 'Due 18 Dec · HDFC · Self',
    tone: 'warn',
  });
  expect(build('', { personId: 'sp' }).banner).toEqual({
    href: '/card/magnus',
    title: 'Magnus bill due in 6 days',
    sub: 'Due 21 Dec · AXIS · Spouse',
    tone: 'warn',
  });
});

test('banner wording for today and tomorrow, none when nothing is close', () => {
  const at = (d: number) =>
    buildWallet({
      banks,
      people,
      accounts,
      cards: [card({ due_day: d })],
      query: '',
      filters: NO_FILTERS,
      today,
    }).banner?.title;
  expect(at(15)).toBe('Infinia bill due today');
  expect(at(16)).toBe('Infinia bill due tomorrow');
  expect(at(23)).toBeUndefined();
});

test('person filter keeps only their rows and banks', () => {
  expect(titles(build('', { personId: 'sp' }))).toEqual(['Magnus']);
});

test.each([
  ['hdfc', ['Savings account', 'Millennia', 'Infinia', 'Regalia Gold']],
  ['regal', ['Regalia Gold']],
  ['daily', ['Millennia']],
  ['4471', ['Cashback']],
  ['4521', ['Savings account']],
  ['nothing', []],
])('search %j gives a flat list', (q, expected) => {
  expect(build(q).results?.map((r) => r.title)).toEqual(expected);
});

test('no search, no flat list', () => {
  expect(build().results).toBeNull();
});

test('search results carry their full context, spoken and shown', () => {
  expect(build('hdfc').results?.map((r) => [r.sub, r.label])).toEqual([
    ['HDFC · Self', 'Savings account ending 4521, HDFC Bank, Self'],
    [
      'HDFC · Debit · linked to Savings ••4521 · Self',
      'Millennia, debit card ending 2231, HDFC Bank, under Savings account ending 4521, Self',
    ],
    [
      'HDFC · Credit · Self · Bill due 18 Dec',
      'Infinia, credit card ending 0830, HDFC Bank, Self, bill due 18 December',
    ],
    ['HDFC · Credit · Self', 'Regalia Gold, credit card ending 6112, HDFC Bank, Self'],
  ]);
});

test('row labels in a bank spell out type, parent and owner', () => {
  const hdfc = build().groups[1]?.sections[0]?.items;
  expect(hdfc?.[0]?.row.label).toBe('Savings account ending 4521, Self');
  expect(hdfc?.[0]?.children[0]?.label).toBe(
    'Millennia, debit card ending 2231, under Savings account ending 4521, Self',
  );
});

test('filters: bank, type and network narrow the rows', () => {
  expect(titles(build('', { bankId: 'hdfc', type: 'credit' }))).toEqual([
    'Infinia',
    'Regalia Gold',
  ]);
  expect(titles(build('', { type: 'account' }))).toEqual(['Savings account']);
  expect(titles(build('', { type: 'debit' }))).toEqual(['Millennia']);
  const rupay = buildWallet({
    banks,
    people,
    accounts,
    today,
    query: '',
    cards: [...cards, card({ id: 'r', name: 'RuPay Select', network: 'rupay' })],
    filters: { ...NO_FILTERS, network: 'rupay' },
  });
  expect(titles(rupay)).toEqual(['RuPay Select']);
});

test('filter count: bank, type and network, not the person', () => {
  expect(filterCount(NO_FILTERS)).toBe(0);
  expect(filterCount({ ...NO_FILTERS, personId: 'sp' })).toBe(0);
  expect(filterCount({ bankId: 'hdfc', personId: null, type: 'credit', network: 'visa' })).toBe(3);
});

test('a debit card whose account is filtered out shows its context', () => {
  const g = build('', { type: 'debit' }).groups[0];
  expect(tree(g)).toEqual([
    [null, false, 'debit', 'Millennia', '2231', 'HDFC · Debit · linked to Savings ••4521 · Self'],
  ]);
});

test('expiry: a line within 30 days, red and last once expired, and a banner', () => {
  const w = buildWallet({
    banks,
    people,
    accounts,
    today,
    query: '',
    filters: NO_FILTERS,
    cards: [
      card({ id: 'old', name: 'Old', expiry_month: 11, expiry_year: 2026 }),
      card({ id: 'soon', name: 'Soon', expiry_month: 12, expiry_year: 2026 }),
      card({ id: 'later', name: 'Later', expiry_month: 3, expiry_year: 2027 }),
    ],
  });
  const rows = w.groups[0]?.sections[0]?.items.slice(1).map((i) => i.row);
  expect(rows?.map((x) => [x.title, x.sub, x.tone])).toEqual([
    ['Later', null, null],
    ['Soon', 'Expires Dec 26', null],
    ['Old', 'Expired', 'bad'],
  ]);
  expect(w.banner).toEqual({
    href: '/card/old',
    title: 'Old expired in Nov',
    sub: 'Add the new expiry, or archive the old card.',
    tone: 'bad',
  });
});

test('an add-on under its primary says whose card it is; alone it names its primary', () => {
  const w = buildWallet({
    banks,
    people,
    accounts,
    today,
    query: '',
    filters: NO_FILTERS,
    cards: [
      card({ id: 'p', due_day: 20 }),
      card({ id: 'a', person_id: 'sp', last4: '4417', primary_card_id: 'p', is_addon: 1 }),
      card({ id: 'b', last4: '4418', primary_card_id: 'p', is_addon: 1 }),
    ],
  });
  const p = w.groups[0]?.sections.flatMap((s) => s.items).find((i) => i.row.id === 'p');
  expect(p?.children.map((x) => [x.sub, x.label])).toEqual([
    ['Add-on · Spouse', 'Infinia, credit card ending 4417, add-on of Infinia ending 0830, Spouse'],
    ['Add-on', 'Infinia, credit card ending 4418, add-on of Infinia ending 0830, Self'],
  ]);
  const alone = buildWallet({
    banks,
    people,
    accounts,
    today,
    query: '',
    filters: { ...NO_FILTERS, personId: 'sp' },
    cards: [
      card({ id: 'p', due_day: 20 }),
      card({ id: 'a', person_id: 'sp', last4: '4417', primary_card_id: 'p', is_addon: 1 }),
    ],
  });
  expect(tree(alone.groups[0])).toEqual([
    [null, false, 'credit', 'Infinia', '4417', 'HDFC · Add-on of Infinia ••0830 · Spouse'],
  ]);
});

test('an add-on whose primary is not saved: says so, no bill, no banner', () => {
  const w = buildWallet({
    banks,
    people,
    accounts,
    today,
    query: '',
    filters: NO_FILTERS,
    cards: [card({ id: 'a', person_id: 'sp', last4: '4417', is_addon: 1 })],
  });
  const row = w.groups[0]?.sections[1]?.items[0]?.row;
  expect([row?.sub, row?.tone]).toEqual(['Add-on · primary not saved', null]);
  expect(row?.label).toBe('Infinia, credit card ending 4417, add-on, primary not saved, Spouse');
  expect(w.groups[0]?.due).toBeNull();
  expect(w.banner).toBeNull();
});

test('a paid bill is not a warning: no banner, no folded due, row reads Paid', () => {
  const { groups, banner } = buildWallet({
    banks,
    people,
    accounts,
    cards: [card({ id: 'infinia', due_day: 18, paid_dues: '2026-12-18' })],
    query: '',
    filters: NO_FILTERS,
    today,
  });
  expect(banner).toBeNull();
  expect(groups[0]?.due).toBeNull();
  const row = groups[0]?.sections[0]?.items.find((i) => i.row.id === 'infinia')?.row;
  expect(row).toMatchObject({ sub: 'Paid', tone: null });
  expect(row?.label).toBe('Infinia, credit card ending 0830, Self, bill paid');
});

test('the banner skips a paid card and shows the next unpaid one', () => {
  const { banner } = buildWallet({
    banks,
    people,
    accounts,
    cards: [
      card({ id: 'infinia', due_day: 18, paid_dues: '2026-12-18' }),
      card({ id: 'magnus', name: 'Magnus', due_day: 21, paid_dues: '2026-12-18' }),
    ],
    query: '',
    filters: NO_FILTERS,
    today,
  });
  expect(banner?.href).toBe('/card/magnus');
});

describe('split by person (#2)', () => {
  const family: Person[] = [
    { id: 'bro', name: 'Brother', is_self: 0, sort_order: 2 },
    { id: 'self', name: 'Self', is_self: 1, sort_order: 5 },
    { id: 'dad', name: 'Father', is_self: 0, sort_order: 1 },
  ];
  const hdfcAccounts = [
    account({ id: 'a-self' }),
    account({ id: 'a-bro', person_id: 'bro', last4: '0011' }),
  ];
  const hdfcCards = [
    card({ id: 'bro-credit', person_id: 'bro', name: 'Millennia', last4: '4444' }),
    card({ id: 'regalia', name: 'Regalia Gold', last4: '1111', due_day: 18 }),
    card({
      id: 'dad-addon',
      person_id: 'dad',
      name: 'Regalia Gold',
      last4: '2208',
      primary_card_id: 'regalia',
      is_addon: 1,
    }),
    card({
      id: 'bro-easy',
      person_id: 'bro',
      kind: 'debit',
      name: 'EasyShop',
      last4: '5100',
      linked_account_id: 'a-bro',
    }),
    card({
      id: 'bro-diners',
      person_id: 'bro',
      name: 'Diners Black',
      last4: '7702',
      is_addon: 1,
    }),
    card({
      id: 'self-debit',
      kind: 'debit',
      name: 'Millennia',
      last4: '1881',
      linked_account_id: 'a-self',
    }),
  ];
  const wallet = (filters: Partial<WalletFilters> = {}, query = '') =>
    buildWallet({
      banks,
      people: family,
      accounts: hdfcAccounts,
      cards: hdfcCards,
      query,
      filters: { ...NO_FILTERS, ...filters },
      today,
    });
  const view = (filters: Partial<WalletFilters> = {}, query = '') =>
    tree(wallet(filters, query).groups[0]);

  test('Self first, then by people order; account → its debit; credit → its add-on', () => {
    expect(view()).toEqual([
      ['Self', false, 'account', 'Savings account', '4521', null],
      [null, true, 'debit', 'Millennia', '1881', null],
      [null, false, 'credit', 'Regalia Gold', '1111', 'Bill due 18 Dec'],
      // Father's add-on sits under Self's primary, with its owner as info.
      [null, true, 'credit', 'Regalia Gold', '2208', 'Add-on · Father'],
      ['Brother', false, 'account', 'Savings account', '0011', null],
      [null, true, 'debit', 'EasyShop', '5100', null],
      [null, false, 'credit', 'Millennia', '4444', null],
      [null, false, 'credit', 'Diners Black', '7702', 'Add-on · primary not saved'],
    ]);
  });

  test('each section counts its rows, children included', () => {
    expect(wallet().groups[0]?.sections.map((s) => [s.personId, s.heading, s.count])).toEqual([
      ['self', 'Self', 4],
      ['bro', 'Brother', 4],
    ]);
  });

  test('summary counts and initials in people order', () => {
    const g = wallet().groups[0];
    expect([g?.summary, g?.initials]).toEqual(['2 accounts · 6 cards', ['B', 'S', 'F']]);
    expect(g?.label).toBe('HDFC Bank, 2 accounts, 6 cards, Brother, Self, Father, bill due 18 Dec');
  });

  test('one person: same nesting, no heading, counts only theirs', () => {
    expect(view({ personId: 'self' })).toEqual([
      [null, false, 'account', 'Savings account', '4521', null],
      [null, true, 'debit', 'Millennia', '1881', null],
      [null, false, 'credit', 'Regalia Gold', '1111', 'Bill due 18 Dec'],
    ]);
    expect(wallet({ personId: 'bro' }).groups[0]?.summary).toBe('1 account · 3 cards');
  });

  test('filtered: an add-on whose primary is hidden stands alone and names it', () => {
    expect(view({ personId: 'dad' })).toEqual([
      [
        null,
        false,
        'credit',
        'Regalia Gold',
        '2208',
        'HDFC · Add-on of Regalia Gold ••1111 · Father',
      ],
    ]);
  });

  test('search: a flat list in bank order, each row with its context', () => {
    expect(wallet({}, 'millennia').results?.map((r) => [r.title, r.sub])).toEqual([
      ['Millennia', 'HDFC · Debit · linked to Savings ••4521 · Self'],
      ['Millennia', 'HDFC · Credit · Brother'],
    ]);
    expect(view({ type: 'debit', personId: 'bro' })).toEqual([
      [
        null,
        false,
        'debit',
        'EasyShop',
        '5100',
        'HDFC · Debit · linked to Savings ••0011 · Brother',
      ],
    ]);
  });
});

test('tracking off: muted row, no folded due, no banner', () => {
  const { groups, banner } = buildWallet({
    banks,
    people,
    accounts,
    cards: [card({ id: 'infinia', due_day: 19, track_bill_paid: 0, created_at: '2026-01-01' })],
    query: '',
    filters: NO_FILTERS,
    today,
  });
  expect(banner).toBeNull();
  expect(groups[0]?.due).toBeNull();
  expect(groups[0]?.label).toBe('HDFC Bank, 1 account, 1 card, Self');
  const row = groups[0]?.sections[0]?.items.find((i) => i.row.id === 'infinia')?.row;
  expect(row).toMatchObject({ sub: 'Bill due 19 Dec', tone: null });
});

test('overdue: red row, red folded due, and the banner prefers it over a bill due soon', () => {
  const { groups, banner } = buildWallet({
    banks,
    people,
    accounts,
    cards: [
      card({ id: 'infinia', due_day: 16 }), // due tomorrow
      card({ id: 'magnus', name: 'Magnus', due_day: 5, created_at: '2026-11-20T08:00:00' }),
      card({ id: 'p', name: 'Regalia', due_day: 5, created_at: '2026-11-20T08:00:00' }),
      card({ id: 'addon', name: 'Regalia', primary_card_id: 'p', is_addon: 1 }),
    ],
    query: '',
    filters: NO_FILTERS,
    today,
  });
  const rows = groups[0]?.sections.flatMap((s) => s.items.map((i) => i.row));
  expect(rows?.find((r) => r.id === 'magnus')).toMatchObject({
    sub: 'Overdue · was due 5 Dec',
    tone: 'bad',
  });
  expect(rows?.find((r) => r.id === 'magnus')?.label).toBe(
    'Magnus, credit card ending 0830, Self, bill overdue, was due 5 December',
  );
  // The add-on follows its primary: nested under it, no bill line of its own.
  const regalia = groups[0]?.sections.flatMap((s) => s.items).find((i) => i.row.id === 'p');
  expect(regalia?.children.map((c) => [c.sub, c.tone])).toEqual([['Add-on', null]]);
  expect(groups[0]?.due).toEqual({ text: 'Was due 5 Dec', tone: 'bad' });
  expect(groups[0]?.label).toBe('HDFC Bank, 1 account, 4 cards, Self, bill overdue, was due 5 Dec');
  expect(banner).toEqual({
    href: '/card/magnus',
    title: 'Magnus bill not marked paid',
    sub: 'Was due 5 Dec · HDFC · Self',
    tone: 'bad',
  });
});
