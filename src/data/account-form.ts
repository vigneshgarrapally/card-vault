import { z } from 'zod';

import type { AccountFields, AccountType } from './accounts';
import { optionalText, parseForm, pickBank } from './form-result';
import { SELF_ID } from './people';
import { digitsOnly, IFSC } from './validation';

export interface AccountForm {
  bank_id: string;
  person_id: string;
  holder_name: string;
  type: AccountType;
  number: string;
  customer_id: string;
  ifsc: string;
  upi_id: string;
  branch: string;
  nominee: string;
  notes: string;
}

export const emptyAccountForm = (): AccountForm => ({
  bank_id: '',
  person_id: SELF_ID,
  holder_name: '',
  type: 'savings',
  number: '',
  customer_id: '',
  ifsc: '',
  upi_id: '',
  branch: '',
  nominee: '',
  notes: '',
});

const schema: z.ZodType<AccountFields, AccountForm> = z.object({
  bank_id: pickBank,
  person_id: z.string().min(1),
  holder_name: optionalText,
  type: z.enum(['savings', 'salary', 'current', 'joint']),
  number: z
    .string()
    .transform(digitsOnly)
    .refine((s) => /^\d{6,20}$/.test(s), 'Use 6 to 20 digits.'),
  customer_id: optionalText,
  ifsc: z
    .string()
    .transform((s) => s.trim().toUpperCase() || null)
    .refine((s) => s === null || IFSC.test(s), 'IFSC is 11 characters, like HDFC0001234.'),
  upi_id: optionalText.refine(
    (s) => s === null || /^[\w.-]+@[\w.-]+$/.test(s),
    'A UPI ID looks like name@bank.',
  ),
  branch: optionalText,
  nominee: optionalText,
  notes: optionalText,
});

export const parseAccountForm = (form: AccountForm) => parseForm(schema, form);

/**
 * Change the owner, keeping the holder name in step with Self's suggestion: switching to Self
 * fills a blank name with it; switching away drops it if it's still the untouched suggestion.
 */
export function withOwner(form: AccountForm, person_id: string, suggestion: string | null) {
  let holder_name = form.holder_name;
  if (person_id === SELF_ID && !holder_name.trim()) holder_name = suggestion ?? '';
  else if (person_id !== SELF_ID && suggestion && holder_name === suggestion) holder_name = '';
  return { ...form, person_id, holder_name };
}

/** A blank customer ID, or one still showing the old suggestion, follows the new suggestion. */
export function withCustomerId(form: AccountForm, prev: string | null, next: string | null) {
  if (form.customer_id && form.customer_id !== prev) return form;
  return { ...form, customer_id: next ?? '' };
}
