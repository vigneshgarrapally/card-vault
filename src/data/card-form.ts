import { z } from 'zod';

import type { Card, CardFields, CardKind } from './cards';
import { optionalText, parseForm, pickBank, rupees } from './form-result';
import { SELF_ID } from './people';
import {
  cardNetwork,
  digitsOnly,
  formatCardNumber,
  formatExpiry,
  isExpired,
  luhnValid,
  parseExpiry,
  type Network,
} from './validation';

/** The primary picker's "Not in the vault" choice: an add-on with no primary saved here. */
export const NOT_IN_VAULT = 'not-in-vault';

/** What the Add / edit card screen holds while typing. */
export interface CardForm {
  kind: CardKind;
  bank_id: string;
  person_id: string;
  name: string;
  nickname: string;
  number: string;
  expiry: string;
  name_on_card: string;
  /** Blank: not saved, or (editing a card with one) keep the saved CVV. */
  cvv: string;
  /** Editing: "Remove saved CVV" was tapped. */
  remove_cvv: boolean;
  notes: string;
  statement_day: number | null;
  due_day: number | null;
  /** Rupees as typed, e.g. "₹10,00,000". */
  credit_limit: string;
  remind_days_before: number | null;
  linked_account_id: string | null;
  /** null until picked; the number's network is shown meanwhile. */
  network: Network | null;
  variant: string | null;
  is_addon: boolean;
  primary_card_id: string | null;
  track_bill_paid: boolean;
}

export const emptyCardForm = (kind: CardKind = 'credit'): CardForm => ({
  kind,
  bank_id: '',
  person_id: SELF_ID,
  name: '',
  nickname: '',
  number: '',
  expiry: '',
  name_on_card: '',
  cvv: '',
  remove_cvv: false,
  notes: '',
  statement_day: null,
  due_day: null,
  credit_limit: '',
  remind_days_before: 3,
  linked_account_id: null,
  network: null,
  variant: null,
  is_addon: false,
  primary_card_id: null,
  track_bill_paid: true,
});

/** `notes` is secret, so it comes separately (after a fresh check), not on the card. */
export const cardToForm = (c: Card, notes: string | null = null): CardForm => ({
  kind: c.kind,
  bank_id: c.bank_id,
  person_id: c.person_id,
  name: c.name,
  nickname: c.nickname ?? '',
  number: formatCardNumber(c.number),
  expiry: formatExpiry(c.expiry_month, c.expiry_year),
  name_on_card: c.name_on_card ?? '',
  cvv: '',
  remove_cvv: false,
  notes: notes ?? '',
  statement_day: c.statement_day,
  due_day: c.due_day,
  credit_limit: c.credit_limit_paise === null ? '' : String(c.credit_limit_paise / 100),
  remind_days_before: c.remind_days_before,
  linked_account_id: c.linked_account_id,
  network: c.network,
  variant: c.variant,
  is_addon: c.is_addon === 1,
  primary_card_id: c.primary_card_id ?? (c.is_addon === 1 ? NOT_IN_VAULT : null),
  // An add-on or debit card stores 0; turning it into a primary credit card starts tracked.
  track_bill_paid: c.track_bill_paid === 1 || c.kind === 'debit' || c.is_addon === 1,
});

/** The network shown: the one picked, else the number's. */
export const formNetwork = (f: CardForm): Network => f.network ?? cardNetwork(digitsOnly(f.number));

interface Context {
  isNew: boolean;
  /** The card being edited already has a CVV saved. */
  hadCvv: boolean;
  today: Date;
}

const schema = ({ isNew, hadCvv, today }: Context) =>
  z
    .object({
      kind: z.enum(['credit', 'debit']),
      bank_id: pickBank,
      person_id: z.string().min(1),
      name: z.string().trim().min(1, 'Give the card a name, like Infinia.'),
      nickname: optionalText,
      number: z
        .string()
        .transform(digitsOnly)
        .refine(luhnValid, 'That number doesn’t check out. Look for a typo.'),
      expiry: z.string().transform((s, ctx) => {
        const e = parseExpiry(s);
        if (!e) ctx.addIssue({ code: 'custom', message: 'Use MM/YY, like 03/29.' });
        else if (isNew && isExpired(e.month, e.year, today)) {
          ctx.addIssue({ code: 'custom', message: 'This card has already expired.' });
        }
        return e ?? { month: 0, year: 0 };
      }),
      name_on_card: optionalText,
      cvv: z.string().trim(),
      remove_cvv: z.boolean(),
      notes: optionalText,
      statement_day: z.number().nullable(),
      due_day: z.number().nullable(),
      credit_limit: rupees,
      remind_days_before: z.number().nullable(),
      linked_account_id: z.string().nullable(),
      network: z.custom<Network>().nullable(),
      variant: z.string().nullable(),
      is_addon: z.boolean(),
      primary_card_id: z.string().nullable(),
      track_bill_paid: z.boolean(),
    })
    .transform(
      (
        { expiry, cvv, remove_cvv, credit_limit, is_addon, primary_card_id, ...rest },
        ctx,
      ): CardFields => {
        let savedCvv: string | null | undefined = null;
        if (cvv !== '' && !/^\d{3,4}$/.test(cvv)) {
          ctx.addIssue({ code: 'custom', path: ['cvv'], message: 'CVV is 3 or 4 digits.' });
        } else if (cvv !== '') savedCvv = cvv;
        else if (hadCvv && !remove_cvv) savedCvv = undefined;
        if (is_addon && !primary_card_id) {
          ctx.addIssue({
            code: 'custom',
            path: ['primary_card_id'],
            message: 'Pick the primary card.',
          });
        }
        return {
          ...rest,
          expiry_month: expiry.month,
          expiry_year: expiry.year,
          cvv: savedCvv,
          credit_limit_paise: credit_limit,
          is_addon,
          primary_card_id: is_addon && primary_card_id !== NOT_IN_VAULT ? primary_card_id : null,
        };
      },
    );

export const parseCardForm = (form: CardForm, ctx: Context) => parseForm(schema(ctx), form);
