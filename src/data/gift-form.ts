import { z } from 'zod';

import { formatDate, fromIsoDate, isoDate, monthFromName } from './dates';
import { optionalText, parseForm, rupees } from './form-result';
import type { GiftCard, GiftCardFields } from './gift-cards';
import { SELF_ID } from './people';
import { digitsOnly, formatCardNumber } from './validation';

/** What the Add / edit gift card screen holds while typing. */
export interface GiftForm {
  person_id: string;
  /** '' until a brand is picked. */
  brand_id: string;
  number: string;
  /** Blank: not saved, or (editing one with a PIN) keep the saved PIN. */
  pin: string;
  /** Editing: "Remove saved PIN" was tapped. */
  remove_pin: boolean;
  /** Rupees as typed. */
  balance: string;
  value: string;
  /** "26/12/2026" or "26 Dec 2026"; blank = never expires. */
  expiry: string;
  notes: string;
}

export const emptyGiftForm = (): GiftForm => ({
  person_id: SELF_ID,
  brand_id: '',
  number: '',
  pin: '',
  remove_pin: false,
  balance: '',
  value: '',
  expiry: '',
  notes: '',
});

const asRupees = (paise: number | null) => (paise === null ? '' : String(paise / 100));

/** A new card from "Add another <brand>": brand, owner and original value (paise) as route params. */
export function newGiftForm(
  p: { brand_id?: string; person?: string; value?: string },
  people: readonly { id: string }[],
): GiftForm {
  const blank = emptyGiftForm();
  const paise = Number(p.value);
  return {
    ...blank,
    brand_id: p.brand_id ?? '',
    person_id:
      p.person !== undefined && people.some((x) => x.id === p.person) ? p.person : blank.person_id,
    value: Number.isSafeInteger(paise) && paise > 0 ? asRupees(paise) : '',
  };
}

export const giftToForm = (g: GiftCard): GiftForm => ({
  person_id: g.person_id,
  brand_id: g.brand_id,
  number: g.number ? formatCardNumber(g.number) : '',
  pin: '',
  remove_pin: false,
  balance: asRupees(g.balance_paise),
  value: asRupees(g.value_paise),
  expiry: g.expiry_date ? formatDate(fromIsoDate(g.expiry_date)) : '',
  notes: g.notes ?? '',
});

const BAD_DATE = 'Use a date like 26/12/2026.';
const NO_BALANCE = 'Add the balance left.';

/** "26/12/2026", "26-12-2026" or "26 Dec 2026" → that date, or null when it isn't a real date. */
function parseDate(s: string): Date | null {
  const m = /^(\d{1,2})[\s/.-]+(\d{1,2}|[a-z]{3})[\s/.-]+(\d{4})$/i.exec(s.trim());
  if (!m) return null;
  const [, d = '', mon = '', y = ''] = m;
  const month = /^\d+$/.test(mon) ? Number(mon) : monthFromName(mon);
  const date = new Date(Number(y), month - 1, Number(d));
  return date.getMonth() === month - 1 && date.getDate() === Number(d) ? date : null;
}

const requiredRupees = rupees.transform((p, ctx) => {
  if (p === null) ctx.addIssue({ code: 'custom', message: NO_BALANCE });
  return p ?? 0;
});

interface Context {
  isNew: boolean;
  /** The gift card being edited already has a PIN saved. */
  hadPin: boolean;
  today: Date;
}

const schema = ({ isNew, hadPin, today }: Context) =>
  z
    .object({
      person_id: z.string().min(1),
      brand_id: z.string().min(1, 'Choose the brand.'),
      number: z.string().transform((s) => digitsOnly(s) || null),
      pin: z.string().trim(),
      remove_pin: z.boolean(),
      balance: requiredRupees,
      value: rupees,
      expiry: z.string().transform((s, ctx) => {
        if (!s.trim()) return null;
        const d = parseDate(s);
        if (!d) ctx.addIssue({ code: 'custom', message: BAD_DATE });
        else if (isNew && isoDate(d) < isoDate(today)) {
          ctx.addIssue({ code: 'custom', message: 'This date has passed.' });
        }
        return d ? isoDate(d) : null;
      }),
      notes: optionalText,
    })
    .transform(({ pin, remove_pin, balance, value, expiry, ...rest }): GiftCardFields => {
      let saved: string | null | undefined = null;
      if (pin) saved = pin;
      else if (hadPin && !remove_pin) saved = undefined;
      return {
        ...rest,
        pin: saved,
        balance_paise: balance,
        value_paise: value,
        expiry_date: expiry,
      };
    });

export const parseGiftForm = (form: GiftForm, ctx: Context) => parseForm(schema(ctx), form);

/** The amount typed in Update balance. */
export function parseBalance(
  text: string,
): { ok: true; paise: number } | { ok: false; error: string } {
  const r = rupees.safeParse(text);
  if (!r.success) return { ok: false, error: r.error.issues[0]?.message ?? NO_BALANCE };
  return r.data === null ? { ok: false, error: NO_BALANCE } : { ok: true, paise: r.data };
}
