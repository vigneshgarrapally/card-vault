import { z } from 'zod';

import type { BankFields } from './banks';
import { optionalText, parseForm } from './form-result';

export interface BankForm {
  name: string;
  helpline: string;
}

const schema: z.ZodType<BankFields, BankForm> = z.object({
  name: z.string().trim().min(1, 'Enter the bank’s name.'),
  helpline: optionalText.refine(
    (s) => s === null || /^\+?[\d\s-]{3,20}$/.test(s),
    'Use digits, like 1800 202 6161.',
  ),
});

export const parseBankForm = (form: BankForm) => parseForm(schema, form);
