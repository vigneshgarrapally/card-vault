import {
  billDates,
  planGiftReminders,
  planReminders,
  type Reminder,
  type ReminderCard,
} from '@/reminders/plan';

const card = (over: Partial<ReminderCard> = {}): ReminderCard => ({
  id: 'c1',
  name: 'Infinia',
  nickname: null,
  owner: 'Self',
  kind: 'credit',
  primary_card_id: null,
  due_day: 18,
  remind_days_before: 3,
  expiry_month: 3,
  expiry_year: 2030,
  track_bill_paid: 1,
  paid_dues: null,
  created_at: '2026-12-01T00:00:00', // no earlier bill is overdue
  ...over,
});
const day = (s: string) => new Date(`${s}T00:00:00`);
const at9 = (s: string) => new Date(`${s}T09:00:00`).getTime();

describe('bill due dates', () => {
  test('due day minus N, at 9:00, for the coming months', () => {
    const dates = billDates(18, 3, day('2026-12-06'), 3).map((d) => d.remindAt.getTime());
    expect(dates).toEqual([at9('2026-12-15'), at9('2027-01-15'), at9('2027-02-15')]);
  });

  test('a reminder already past this month starts next month', () => {
    const [first] = billDates(18, 3, new Date('2026-12-15T10:00:00'), 1);
    expect(first?.due).toEqual(day('2027-01-18'));
  });

  test('the 31st in a 30-day month falls on the 30th', () => {
    const dates = billDates(31, 7, day('2027-04-01'), 2);
    expect(dates.map((d) => d.due)).toEqual([day('2027-04-30'), day('2027-05-31')]);
    expect(dates[0]?.remindAt.getTime()).toBe(at9('2027-04-23'));
  });

  test('February: the 30th becomes the 28th, or the 29th in a leap year', () => {
    expect(billDates(30, 3, day('2027-02-01'), 1)[0]?.due).toEqual(day('2027-02-28'));
    expect(billDates(30, 3, day('2028-02-01'), 1)[0]?.due).toEqual(day('2028-02-29'));
  });

  test('a reminder that falls in the previous month (due on the 2nd, 7 days before)', () => {
    expect(billDates(2, 7, day('2027-03-01'), 1)[0]?.remindAt.getTime()).toBe(at9('2027-03-26'));
  });
});

test('bill and expiry reminders name the card and owner only, never numbers or amounts', () => {
  const list = planReminders([card({ nickname: 'Rewards', expiry_month: 1, expiry_year: 2027 })], {
    today: day('2026-12-01'),
  });
  const expiry = list.find((r) => r.kind === 'expiry');
  expect(expiry).toEqual({
    kind: 'expiry',
    href: '/card/c1',
    at: new Date('2027-01-01T09:00:00'),
    title: 'Rewards expires soon',
    body: 'Self · expires in 30 days',
  });
  const bill = list.find((r) => r.kind === 'bill');
  expect(bill).toMatchObject({ title: 'Rewards bill due in 3 days', body: 'Self · due 18 Dec' });
  expect(list.map((r) => r.title + r.body).join(' ')).not.toMatch(/\d{4,}/);
});

test('no bill reminder for add-ons, debit cards, reminder off, or no due day', () => {
  const list = planReminders(
    [
      card({ id: 'addon', primary_card_id: 'c1' }),
      card({ id: 'debit', kind: 'debit', due_day: null, remind_days_before: null }),
      card({ id: 'off', remind_days_before: null }),
      card({ id: 'nodue', due_day: null }),
    ],
    { today: day('2026-12-01') },
  );
  expect(list.filter((r) => r.kind === 'bill')).toEqual([]);
});

test('expiry already within 30 days or past: no expiry reminder', () => {
  const soon = card({ expiry_month: 12, expiry_year: 2026 });
  const kinds = planReminders([soon], { today: day('2026-12-06') }).map((r) => r.kind);
  expect(kinds).not.toContain('expiry');
});

const bills = (over: Partial<ReminderCard>, now: Date) =>
  planReminders([card(over)], { today: now }).filter((r) => r.kind === 'bill');
/** "18 Dec: Infinia bill due in 3 days · Self · due 18 Dec" for each bill reminder. */
const lines = (list: Reminder[]) =>
  list.map(
    (r) => `${String(r.at.getDate())}/${String(r.at.getMonth() + 1)}: ${r.title} · ${r.body}`,
  );

test('tracking off: no bill reminders at all (Bills decision, 12 Dec), expiry still reminds', () => {
  const list = planReminders([card({ paid_dues: '2026-12-18', track_bill_paid: 0 })], {
    today: day('2026-12-01'),
  });
  expect(list.filter((r) => r.kind === 'bill')).toEqual([]);
  expect(list.map((r) => r.kind)).toEqual(['expiry']);
});

describe('bills remind daily from due day minus N until marked paid', () => {
  test('due in 3, 2 days, tomorrow, today, then not marked paid, one a day at 9:00', () => {
    const list = bills({ due_day: 18 }, new Date('2026-12-14T08:00:00'));
    expect(lines(list.slice(0, 7))).toEqual([
      '15/12: Infinia bill due in 3 days · Self · due 18 Dec',
      '16/12: Infinia bill due in 2 days · Self · due 18 Dec',
      '17/12: Infinia bill due tomorrow · Self · due 18 Dec',
      '18/12: Infinia bill due today · Self · due 18 Dec',
      '19/12: Infinia bill not marked paid · Self · was due 18 Dec',
      '20/12: Infinia bill not marked paid · Self · was due 18 Dec',
      '21/12: Infinia bill not marked paid · Self · was due 18 Dec',
    ]);
    expect(list.every((r) => r.at.getHours() === 9 && r.href === '/card/c1')).toBe(true);
  });

  test('daily for the next 14 days, then each later bill’s first reminder (the cap)', () => {
    const list = bills({ due_day: 18 }, new Date('2026-12-14T08:00:00'));
    const daily = list.filter((r) => r.at < day('2026-12-28'));
    expect(daily.map((r) => r.at.getTime())).toEqual(
      [15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27].map((d) => at9(`2026-12-${String(d)}`)),
    );
    expect(lines(list.slice(daily.length))).toEqual([
      '15/1: Infinia bill due in 3 days · Self · due 18 Jan',
      '15/2: Infinia bill due in 3 days · Self · due 18 Feb',
      '15/3: Infinia bill due in 3 days · Self · due 18 Mar',
      '15/4: Infinia bill due in 3 days · Self · due 18 Apr',
      '15/5: Infinia bill due in 3 days · Self · due 18 May',
      '15/6: Infinia bill due in 3 days · Self · due 18 Jun',
    ]);
    // Never more than one a day, and never more than 14 + 6 for a card.
    expect(new Set(list.map((r) => r.at.getTime())).size).toBe(list.length);
    const unpaidForMonths = bills(
      { due_day: 5, created_at: '2026-06-01T00:00:00' },
      day('2026-12-14'),
    );
    expect(unpaidForMonths.length).toBeLessThanOrEqual(20);
  });

  test('marked paid: the rest of that bill stops; the next bill still reminds', () => {
    const list = bills({ due_day: 18, paid_dues: '2026-12-18' }, new Date('2026-12-16T08:00:00'));
    expect(list.filter((r) => r.body.includes('18 Dec'))).toEqual([]);
    expect(lines(list.slice(0, 1))).toEqual([
      '15/1: Infinia bill due in 3 days · Self · due 18 Jan',
    ]);
  });

  test('after 9:00 today’s reminder is past: the first is tomorrow', () => {
    const list = bills({ due_day: 18 }, new Date('2026-12-15T10:00:00'));
    expect(lines(list.slice(0, 1))).toEqual([
      '16/12: Infinia bill due in 2 days · Self · due 18 Dec',
    ]);
  });

  test('reminder days larger than the days left: starts today with what is left', () => {
    const list = bills({ due_day: 18, remind_days_before: 7 }, new Date('2026-12-16T08:00:00'));
    expect(lines(list.slice(0, 3))).toEqual([
      '16/12: Infinia bill due in 2 days · Self · due 18 Dec',
      '17/12: Infinia bill due tomorrow · Self · due 18 Dec',
      '18/12: Infinia bill due today · Self · due 18 Dec',
    ]);
    // A later bill's first reminder is 7 days before it.
    expect(lines(list.filter((r) => r.body.endsWith('18 Jan')).slice(0, 1))).toEqual([
      '11/1: Infinia bill due in 7 days · Self · due 18 Jan',
    ]);
  });

  test('the 31st in a 30-day month: due the 30th, overdue from the 1st', () => {
    const list = bills(
      { due_day: 31, created_at: '2027-04-01T00:00:00' },
      new Date('2027-04-26T08:00:00'),
    );
    expect(lines(list.slice(0, 5))).toEqual([
      '27/4: Infinia bill due in 3 days · Self · due 30 Apr',
      '28/4: Infinia bill due in 2 days · Self · due 30 Apr',
      '29/4: Infinia bill due tomorrow · Self · due 30 Apr',
      '30/4: Infinia bill due today · Self · due 30 Apr',
      '1/5: Infinia bill not marked paid · Self · was due 30 Apr',
    ]);
    const paid = bills(
      { due_day: 31, paid_dues: '2027-04-30', created_at: '2027-04-01T00:00:00' },
      day('2027-04-01'),
    );
    expect(paid[0]?.body).toBe('Self · due 31 May');
  });

  test('February: the 30th is due on the 28th (29th in a leap year)', () => {
    expect(
      lines(
        bills(
          { due_day: 30, created_at: '2027-02-01T00:00:00' },
          new Date('2027-02-25T08:00:00'),
        ).slice(0, 5),
      ),
    ).toEqual([
      '25/2: Infinia bill due in 3 days · Self · due 28 Feb',
      '26/2: Infinia bill due in 2 days · Self · due 28 Feb',
      '27/2: Infinia bill due tomorrow · Self · due 28 Feb',
      '28/2: Infinia bill due today · Self · due 28 Feb',
      '1/3: Infinia bill not marked paid · Self · was due 28 Feb',
    ]);
    const leap = bills({ due_day: 30, created_at: '2028-02-01T00:00:00' }, day('2028-02-27'));
    expect(lines(leap.slice(0, 1))).toEqual([
      '27/2: Infinia bill due in 2 days · Self · due 29 Feb',
    ]);
  });

  test('an overdue bill nags from today, before the next bill’s reminders (older first)', () => {
    // Due on the 5th; on 13 Dec at 8:00 the 5 Dec bill is overdue (Nov's was marked).
    const list = bills({ due_day: 5, paid_dues: '2026-11-05' }, new Date('2026-12-13T08:00:00'));
    expect(list[0]).toEqual({
      kind: 'bill',
      href: '/card/c1',
      at: new Date('2026-12-13T09:00:00'),
      title: 'Infinia bill not marked paid',
      body: 'Self · was due 5 Dec',
    });
    expect(list.slice(0, 14).every((r) => r.body === 'Self · was due 5 Dec')).toBe(true);
  });

  test('none once marked, none before tracking started, none with reminders off', () => {
    const now = new Date('2026-12-13T08:00:00');
    const before = (l: Reminder[]) => l.filter((r) => r.at < day('2026-12-27'));
    expect(before(bills({ due_day: 5, paid_dues: '2026-11-05,2026-12-05' }, now))).toEqual([]);
    const newCard = { due_day: 5, created_at: new Date('2026-12-12T10:00:00').toISOString() };
    expect(before(bills(newCard, now))).toEqual([]);
    expect(bills({ due_day: 5, remind_days_before: null }, now)).toEqual([]);
  });

  test('the first marked bill counts as tracking started, even before the card was added', () => {
    const list = bills(
      {
        due_day: 5,
        created_at: new Date('2026-12-12T10:00:00').toISOString(),
        paid_dues: '2026-10-05,2027-01-05',
      },
      new Date('2026-12-13T08:00:00'),
    );
    // Nov and Dec are both unmarked: one nag a day, naming the latest.
    expect(list.slice(0, 14).map((r) => r.body)).toEqual(
      Array<string>(14).fill('Self · was due 5 Dec'),
    );
  });
});

describe('gift cards', () => {
  const gift = (expiry_date: string) => ({
    id: 'g1',
    brand: 'Tanishq',
    owner: 'Spouse',
    expiry_date,
  });
  const plan = (expiry: string, today: string) =>
    planGiftReminders([gift(expiry)], { today: day(today) });

  test('30 and 7 days before expiry at 9:00, brand and owner only, opening the gift card', () => {
    expect(plan('2027-03-31', '2026-12-12')).toEqual([
      {
        kind: 'gift',
        href: '/gift/g1',
        at: new Date('2027-03-01T09:00:00'),
        title: 'Tanishq gift card expires in 30 days',
        body: 'Spouse · expires 31 Mar',
      },
      {
        kind: 'gift',
        href: '/gift/g1',
        at: new Date('2027-03-24T09:00:00'),
        title: 'Tanishq gift card expires in 7 days',
        body: 'Spouse · expires 31 Mar',
      },
    ]);
  });

  test('month and year boundaries, February in a leap year', () => {
    expect(plan('2027-01-05', '2026-11-01').map((r) => r.at.getTime())).toEqual([
      at9('2026-12-06'),
      at9('2026-12-29'),
    ]);
    expect(plan('2028-03-01', '2028-01-01').map((r) => r.at.getTime())).toEqual([
      at9('2028-01-31'),
      at9('2028-02-23'),
    ]);
  });

  test('past reminders are skipped', () => {
    expect(plan('2026-12-26', '2026-12-12').map((r) => r.title)).toEqual([
      'Tanishq gift card expires in 7 days',
    ]);
    expect(plan('2026-12-15', '2026-12-12')).toEqual([]);
  });
});
