import { z } from 'zod';

export type FormResult<Form, Fields> =
  { ok: true; fields: Fields } | { ok: false; errors: Partial<Record<keyof Form, string>> };

/** Run a zod schema over form state; on failure, the first message for each field. */
export function parseForm<Form, Fields>(
  schema: z.ZodType<Fields, Form>,
  form: Form,
): FormResult<Form, Fields> {
  const r = schema.safeParse(form);
  if (r.success) return { ok: true, fields: r.data };
  const errors: Partial<Record<keyof Form, string>> = {};
  for (const issue of r.error.issues) {
    const key = issue.path[0] as keyof Form;
    errors[key] ??= issue.message;
  }
  return { ok: false, errors };
}

/** Trimmed text, or null when blank. */
export const optionalText = z.string().transform((s) => s.trim() || null);

export const pickBank = z.string().min(1, 'Pick a bank.');

/** Rupees as typed ("₹10,00,000", "1500.50") → integer paise, or null when blank. */
export const rupees = z
  .string()
  .transform((s) => s.replace(/[₹,\s]/g, ''))
  .refine((s) => /^(\d{1,12}(\.\d{1,2})?)?$/.test(s), 'Use digits only, like 500000.')
  .transform((s) => (s ? Math.round(Number(s) * 100) : null));
