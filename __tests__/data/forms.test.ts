import { parseAccountForm, emptyAccountForm, withCustomerId, withOwner } from '@/data/account-form';
import { parseBankForm } from '@/data/bank-form';
import {
  cardToForm,
  emptyCardForm,
  NOT_IN_VAULT,
  parseCardForm,
  type CardForm,
} from '@/data/card-form';
import type { Card } from '@/data/cards';
import { SELF_ID } from '@/data/people';

const today = new Date(2026, 11, 5);

const form = (over: Partial<CardForm> = {}): CardForm => ({
  ...emptyCardForm(),
  bank_id: 'b1',
  name: ' Infinia ',
  number: '4111 1111 1111 1111',
  expiry: '03/29',
  ...over,
});

const ok = (r: ReturnType<typeof parseCardForm>) => {
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.fields;
};

describe('card form', () => {
  test('a new form defaults to a credit card for Self, reminder 3 days before', () => {
    expect(emptyCardForm()).toMatchObject({
      kind: 'credit',
      person_id: SELF_ID,
      remind_days_before: 3,
      cvv: '',
      remove_cvv: false,
      is_addon: false,
    });
  });

  test('valid input becomes clean fields', () => {
    const f = ok(
      parseCardForm(
        form({ nickname: '', credit_limit: '₹10,00,000', due_day: 18, name_on_card: ' T P ' }),
        { isNew: true, hadCvv: false, today },
      ),
    );
    expect(f).toMatchObject({
      name: 'Infinia',
      nickname: null,
      number: '4111111111111111',
      expiry_month: 3,
      expiry_year: 2029,
      name_on_card: 'T P',
      credit_limit_paise: 100_000_000,
      due_day: 18,
      cvv: null,
    });
  });

  test('each bad field gets its own message', () => {
    const r = parseCardForm(
      form({
        bank_id: '',
        name: '  ',
        number: '4111 1111 1111 1112',
        expiry: '13/29',
        credit_limit: 'ten',
      }),
      { isNew: true, hadCvv: false, today },
    );
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors).toEqual({
      bank_id: 'Pick a bank.',
      name: 'Give the card a name, like Infinia.',
      number: 'That number doesn’t check out. Look for a typo.',
      expiry: 'Use MM/YY, like 03/29.',
      credit_limit: 'Use digits only, like 500000.',
    });
  });

  test('a past expiry is refused when adding, allowed when editing', () => {
    const past = form({ expiry: '11/26' });
    const r = parseCardForm(past, { isNew: true, hadCvv: false, today });
    expect(!r.ok && r.errors.expiry).toBe('This card has already expired.');
    expect(parseCardForm(past, { isNew: false, hadCvv: false, today }).ok).toBe(true);
  });

  test('CVV: blank is not saved, 3–4 digits are; on edit blank keeps it and Remove clears it', () => {
    const add = { isNew: true, hadCvv: false, today };
    const edit = { isNew: false, hadCvv: true, today };
    expect(ok(parseCardForm(form({ cvv: '' }), add)).cvv).toBeNull();
    expect(ok(parseCardForm(form({ cvv: '1234' }), add)).cvv).toBe('1234');
    expect(ok(parseCardForm(form({ cvv: '' }), edit)).cvv).toBeUndefined();
    expect(ok(parseCardForm(form({ cvv: '', remove_cvv: true }), edit)).cvv).toBeNull();
    const bad = parseCardForm(form({ cvv: '12' }), add);
    expect(!bad.ok && bad.errors.cvv).toBe('CVV is 3 or 4 digits.');
  });

  test('network and variant pass through; a debit form starts as debit', () => {
    const f = ok(
      parseCardForm(form({ network: 'rupay', variant: 'Select' }), {
        isNew: true,
        hadCvv: false,
        today,
      }),
    );
    expect(f).toMatchObject({ network: 'rupay', variant: 'Select', primary_card_id: null });
    expect(emptyCardForm('debit').kind).toBe('debit');
  });

  test('an add-on needs its primary card', () => {
    const opts = { isNew: true, hadCvv: false, today };
    const missing = parseCardForm(form({ is_addon: true }), opts);
    expect(!missing.ok && missing.errors.primary_card_id).toBe('Pick the primary card.');
    expect(
      ok(parseCardForm(form({ is_addon: true, primary_card_id: 'p1' }), opts)).primary_card_id,
    ).toBe('p1');
    expect(
      ok(parseCardForm(form({ is_addon: false, primary_card_id: 'p1' }), opts)).primary_card_id,
    ).toBeNull();
  });

  test('"Not in the vault": an add-on with no primary; it round-trips through the form', () => {
    const opts = { isNew: true, hadCvv: false, today };
    const f = ok(
      parseCardForm(form({ is_addon: true, primary_card_id: NOT_IN_VAULT, due_day: 18 }), opts),
    );
    expect(f).toMatchObject({ is_addon: true, primary_card_id: null });
    const saved = { ...f, has_cvv: 0, is_addon: 1, track_bill_paid: 0, due_day: null } as never;
    expect(cardToForm(saved)).toMatchObject({ is_addon: true, primary_card_id: NOT_IN_VAULT });
    expect(ok(parseCardForm(form({ is_addon: false }), opts)).is_addon).toBe(false);
    expect(
      ok(parseCardForm(form({ is_addon: false, primary_card_id: NOT_IN_VAULT }), opts)),
    ).toMatchObject({ is_addon: false, primary_card_id: null });
  });

  test('a saved card fills the form back, CVV left blank', () => {
    const card = {
      kind: 'credit',
      bank_id: 'b1',
      person_id: SELF_ID,
      name: 'Infinia',
      nickname: null,
      number: '4111111111111111',
      expiry_month: 3,
      expiry_year: 2029,
      name_on_card: null,
      has_notes: 1,
      statement_day: 28,
      due_day: 18,
      credit_limit_paise: 100_000_000,
      remind_days_before: null,
      linked_account_id: null,
      network: 'visa',
      variant: 'Infinite',
      primary_card_id: null,
      is_addon: 0,
      has_cvv: 1,
      track_bill_paid: 0,
    } as Card;
    expect(cardToForm(card, 'n')).toEqual({
      kind: 'credit',
      bank_id: 'b1',
      person_id: SELF_ID,
      name: 'Infinia',
      nickname: '',
      number: '4111 1111 1111 1111',
      expiry: '03/29',
      name_on_card: '',
      cvv: '',
      remove_cvv: false,
      notes: 'n',
      statement_day: 28,
      due_day: 18,
      credit_limit: '1000000',
      remind_days_before: null,
      linked_account_id: null,
      network: 'visa',
      variant: 'Infinite',
      is_addon: false,
      primary_card_id: null,
      track_bill_paid: false,
    });
    expect(cardToForm({ ...card, credit_limit_paise: null }).credit_limit).toBe('');
    // Add-ons and debit cards store 0; switching one to a primary credit card starts tracked.
    expect(cardToForm({ ...card, kind: 'debit' }).track_bill_paid).toBe(true);
    expect(cardToForm({ ...card, primary_card_id: 'p1', is_addon: 1 }).track_bill_paid).toBe(true);
  });
});

describe('account form', () => {
  const acc = { ...emptyAccountForm(), bank_id: 'b1', number: '5010 0123 4567 4521' };

  test('valid input becomes clean fields', () => {
    const r = parseAccountForm({ ...acc, ifsc: ' hdfc0001234 ', upi_id: '', notes: ' x ' });
    expect(r).toEqual({
      ok: true,
      fields: {
        bank_id: 'b1',
        person_id: SELF_ID,
        holder_name: null,
        type: 'savings',
        number: '5010012345674521',
        customer_id: null,
        ifsc: 'HDFC0001234',
        upi_id: null,
        branch: null,
        nominee: null,
        notes: 'x',
      },
    });
  });

  test('bad fields', () => {
    const r = parseAccountForm({
      ...acc,
      bank_id: '',
      number: '12',
      ifsc: 'HDFC1',
      upi_id: 'nope',
    });
    expect(!r.ok && r.errors).toEqual({
      bank_id: 'Pick a bank.',
      number: 'Use 6 to 20 digits.',
      ifsc: 'IFSC is 11 characters, like HDFC0001234.',
      upi_id: 'A UPI ID looks like name@bank.',
    });
  });
});

describe('account holder suggestion', () => {
  const form = { ...emptyAccountForm(), holder_name: '' };
  test('switching to Self fills a blank holder name; switching away clears the suggestion', () => {
    const self = withOwner({ ...form, person_id: 'p2' }, SELF_ID, 'Test Person');
    expect(self).toMatchObject({ person_id: SELF_ID, holder_name: 'Test Person' });
    expect(withOwner(self, 'p2', 'Test Person')).toMatchObject({
      person_id: 'p2',
      holder_name: '',
    });
  });
  test('a typed name is kept either way; no suggestion changes nothing', () => {
    const typed = { ...form, holder_name: 'Typed Name' };
    expect(withOwner(typed, 'p2', 'Test Person').holder_name).toBe('Typed Name');
    expect(withOwner({ ...typed, person_id: 'p2' }, SELF_ID, 'Test Person').holder_name).toBe(
      'Typed Name',
    );
    expect(withOwner({ ...form, person_id: 'p2' }, SELF_ID, null).holder_name).toBe('');
  });
});

describe('customer ID suggestion', () => {
  const form = emptyAccountForm();
  test('a blank or still-suggested ID follows the suggestion for this person and bank', () => {
    const filled = withCustomerId(form, null, 'CUST82');
    expect(filled.customer_id).toBe('CUST82');
    expect(withCustomerId(filled, 'CUST82', 'OTHER11').customer_id).toBe('OTHER11');
    expect(withCustomerId(filled, 'CUST82', null).customer_id).toBe('');
  });
  test('a typed ID is kept', () => {
    const typed = { ...form, customer_id: 'TYPED1' };
    expect(withCustomerId(typed, 'CUST82', 'OTHER11')).toBe(typed);
  });
});

describe('bank form', () => {
  test('name needed; helpline digits only', () => {
    expect(parseBankForm({ name: ' HDFC Bank ', helpline: '1800 202 6161' })).toEqual({
      ok: true,
      fields: { name: 'HDFC Bank', helpline: '1800 202 6161' },
    });
    const r = parseBankForm({ name: '', helpline: 'call me' });
    expect(!r.ok && r.errors).toEqual({
      name: 'Enter the bank’s name.',
      helpline: 'Use digits, like 1800 202 6161.',
    });
  });
});
