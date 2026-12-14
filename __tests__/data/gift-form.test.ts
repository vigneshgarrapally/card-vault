import {
  emptyGiftForm,
  giftToForm,
  newGiftForm,
  parseBalance,
  parseGiftForm,
  type GiftForm,
} from '@/data/gift-form';
import type { GiftCard } from '@/data/gift-cards';
import { SELF_ID } from '@/data/people';

const today = new Date('2026-12-12T10:00:00');
const NEW = { isNew: true, hadPin: false, today };
const form = (over: Partial<GiftForm> = {}): GiftForm => ({
  ...emptyGiftForm(),
  brand_id: 'gb-tanishq',
  number: '7012 3345 9081 4471',
  balance: '₹13,345',
  value: '25,000',
  expiry: '26/12/2026',
  ...over,
});

test('a full form parses into fields: money in paise, date as YYYY-MM-DD', () => {
  expect(parseGiftForm(form({ pin: ' 123456 ', notes: ' note ' }), NEW)).toEqual({
    ok: true,
    fields: {
      person_id: SELF_ID,
      brand_id: 'gb-tanishq',
      number: '7012334590814471',
      pin: '123456',
      balance_paise: 1_334_500,
      value_paise: 2_500_000,
      expiry_date: '2026-12-26',
      notes: 'note',
    },
  });
});

test('optional fields left blank are null; "26 Dec 2026" is a date too', () => {
  const r = parseGiftForm(form({ number: '', value: '', expiry: '', balance: '0' }), NEW);
  expect(r).toMatchObject({
    ok: true,
    fields: { number: null, value_paise: null, expiry_date: null, pin: null, balance_paise: 0 },
  });
  expect(parseGiftForm(form({ expiry: '1 jan 2027' }), NEW)).toMatchObject({
    fields: { expiry_date: '2027-01-01' },
  });
});

test('brand and balance are needed; bad money and dates are explained', () => {
  expect(parseGiftForm(form({ brand_id: '', balance: '' }), NEW)).toEqual({
    ok: false,
    errors: { brand_id: 'Choose the brand.', balance: 'Add the balance left.' },
  });
  expect(parseGiftForm(form({ value: '12abc', expiry: '31/02/2027' }), NEW)).toEqual({
    ok: false,
    errors: { value: 'Use digits only, like 500000.', expiry: 'Use a date like 26/12/2026.' },
  });
  expect(parseGiftForm(form({ expiry: 'soon' }), NEW)).toMatchObject({
    errors: { expiry: 'Use a date like 26/12/2026.' },
  });
});

test('a date already past: refused for a new gift card, allowed when editing', () => {
  expect(parseGiftForm(form({ expiry: '11/12/2026' }), NEW)).toMatchObject({
    errors: { expiry: 'This date has passed.' },
  });
  expect(parseGiftForm(form({ expiry: '12/12/2026' }), NEW)).toMatchObject({ ok: true });
  expect(parseGiftForm(form({ expiry: '11/12/2026' }), { ...NEW, isNew: false })).toMatchObject({
    ok: true,
    fields: { expiry_date: '2026-12-11' },
  });
});

test('editing: a blank PIN keeps the saved one; Remove clears it', () => {
  const ctx = { isNew: false, hadPin: true, today };
  const pin = (f: GiftForm) => {
    const r = parseGiftForm(f, ctx);
    return r.ok ? r.fields.pin : 'error';
  };
  expect(pin(form())).toBeUndefined();
  expect(pin(form({ remove_pin: true }))).toBeNull();
  expect(pin(form({ pin: '4321' }))).toBe('4321');
});

test('a saved gift card fills the form back', () => {
  const g: GiftCard = {
    id: 'g1',
    person_id: SELF_ID,
    owner: 'Self',
    brand: 'Tanishq',
    brand_id: 'gb-tanishq',
    brand_category: 'beauty',
    number: '7012334590814471',
    has_pin: 1,
    balance_paise: 1_334_550,
    value_paise: null,
    expiry_date: '2026-12-26',
    notes: null,
    used_up_at: null,
    archived_at: null,
    created_at: '2026-11-02T10:00:00.000Z',
  };
  expect(giftToForm(g)).toEqual({
    person_id: SELF_ID,
    brand_id: 'gb-tanishq',
    number: '7012 3345 9081 4471',
    pin: '',
    remove_pin: false,
    balance: '13345.5',
    value: '',
    expiry: '26 Dec 2026',
    notes: '',
  });
  expect(giftToForm({ ...g, number: null, expiry_date: null, value_paise: 100 })).toMatchObject({
    number: '',
    expiry: '',
    value: '1',
  });
});

test('the Update balance amount', () => {
  expect(parseBalance('₹1,500')).toEqual({ ok: true, paise: 150_000 });
  expect(parseBalance('')).toEqual({ ok: false, error: 'Add the balance left.' });
  expect(parseBalance('x')).toEqual({ ok: false, error: 'Use digits only, like 500000.' });
});

test('a new gift card can start from "Add another" params', () => {
  const people = [{ id: SELF_ID }, { id: 'dad' }];
  expect(newGiftForm({ brand_id: 'gb-tanishq', person: 'dad', value: '1000000' }, people)).toEqual({
    ...emptyGiftForm(),
    brand_id: 'gb-tanishq',
    person_id: 'dad',
    value: '10000',
  });
  // Unknown person or a bad value fall back to the blank form's.
  expect(newGiftForm({ person: 'gone', value: 'x' }, people)).toEqual(emptyGiftForm());
  expect(newGiftForm({}, people)).toEqual(emptyGiftForm());
});
