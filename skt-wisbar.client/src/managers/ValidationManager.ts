// Input and entity validation, the front-end twin of the backend's Utils/Validations.
// Codes follow "<Entity>.<Field>.<Problem>", e.g. "Item.Code.TooShort".
import { AppError } from './AppError';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export class Validator {
  private readonly entity: string;
  private readonly errors: string[] = [];

  constructor(entity: string) {
    this.entity = entity;
  }

  private add(field: string, problem: string) {
    this.errors.push(`${this.entity}.${cap(field)}.${problem}`);
    return this;
  }

  required(field: string, value: unknown) {
    if (ValidationManager.isEmpty(value)) this.add(field, 'Required');
    return this;
  }

  length(field: string, value: string | null | undefined, min: number, max: number) {
    if (value === null || value === undefined || value === '') return this;
    if (value.trim().length < min) this.add(field, 'TooShort');
    else if (value.length > max) this.add(field, 'TooLong');
    return this;
  }

  id(field: string, value: number | null | undefined, optional = false) {
    if (value === null || value === undefined) { if (!optional) this.add(field, 'Required'); return this; }
    if (!Number.isInteger(value) || value <= 0) this.add(field, 'InvalidId');
    return this;
  }

  positive(field: string, value: number | null | undefined) {
    if (value === null || value === undefined || Number.isNaN(value)) return this.add(field, 'Required');
    if (value <= 0) this.add(field, 'MustBePositive');
    return this;
  }

  nonNegative(field: string, value: number | null | undefined) {
    if (value !== null && value !== undefined && value < 0) this.add(field, 'Negative');
    return this;
  }

  range(field: string, value: number | null | undefined, min: number, max: number) {
    if (value !== null && value !== undefined && (value < min || value > max)) this.add(field, 'OutOfRange');
    return this;
  }

  oneOf(field: string, value: unknown, values: readonly unknown[]) {
    if (value !== null && value !== undefined && !values.includes(value)) this.add(field, 'InvalidValue');
    return this;
  }

  date(field: string, value: string | null | undefined, optional = false) {
    if (!value) { if (!optional) this.add(field, 'Required'); return this; }
    if (!ValidationManager.isDate(value)) this.add(field, 'InvalidDate');
    return this;
  }

  /** valid_until must not be before valid_from (or expiry before production…). */
  order(field: string, from: string | number | null | undefined, until: string | number | null | undefined) {
    if (from !== null && from !== undefined && until !== null && until !== undefined && until < from) this.add(field, 'InvalidOrder');
    return this;
  }

  pattern(field: string, value: string | null | undefined, re: RegExp) {
    if (value && !re.test(value)) this.add(field, 'InvalidFormat');
    return this;
  }

  /** A custom rule: the full code is given. */
  check(ok: boolean, code: string) {
    if (!ok) this.errors.push(code);
    return this;
  }

  get list(): string[] {
    return [...this.errors];
  }
}

export const ValidationManager = {
  for(entity: string) {
    return new Validator(entity);
  },

  isEmpty(value: unknown): boolean {
    return value === null || value === undefined || (typeof value === 'string' && value.trim() === '') || (typeof value === 'number' && Number.isNaN(value));
  },

  isDate(value: string): boolean {
    return /^\d{4}-\d{2}-\d{2}/.test(value) && !Number.isNaN(Date.parse(value.length === 10 ? `${value}T00:00:00Z` : value));
  },

  /** Throws the first error code of an entity (all codes are in data.codes). */
  assertValid(entity: { validate(): string[] }) {
    const codes = entity.validate();
    if (codes.length) throw new AppError(codes[0], { codes });
  },

  assert(ok: boolean, code: string, data?: unknown): void {
    if (!ok) throw new AppError(code, data);
  },

  // ---- parsing user input (the controller's job, like RequestValidation in the backend)

  parseId(value: unknown, field: string): number {
    const n = typeof value === 'number' ? value : Number(String(value ?? '').trim());
    if (!Number.isInteger(n) || n <= 0) throw new AppError(`Request.${cap(field)}.InvalidId`);
    return n;
  },

  parseOptionalId(value: unknown, field: string): number | null {
    if (ValidationManager.isEmpty(value)) return null;
    return ValidationManager.parseId(value, field);
  },

  /** Accepts "12,5" (Indonesian decimal comma) as well as "12.5". */
  parseNumber(value: unknown, field: string): number {
    const raw = String(value ?? '').trim();
    // "1.234,5" (Indonesian) → 1234.5; "12.5" stays as it is
    const n = typeof value === 'number' ? value : Number(raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw);
    if (ValidationManager.isEmpty(value) || !Number.isFinite(n)) throw new AppError(`Request.${cap(field)}.InvalidNumber`);
    return n;
  },

  parseOptionalNumber(value: unknown, field: string): number | null {
    if (ValidationManager.isEmpty(value)) return null;
    return ValidationManager.parseNumber(value, field);
  },

  parseText(value: unknown): string | null {
    const t = String(value ?? '').trim();
    return t === '' ? null : t;
  },

  requireText(value: unknown, field: string): string {
    const t = ValidationManager.parseText(value);
    if (t === null) throw new AppError(`Request.${cap(field)}.Required`);
    return t;
  },

  parseDate(value: unknown, field: string): string {
    const t = String(value ?? '').trim();
    if (!ValidationManager.isDate(t)) throw new AppError(`Request.${cap(field)}.InvalidDate`);
    return t.slice(0, 10);
  },

  parseOptionalDate(value: unknown, field: string): string | null {
    if (ValidationManager.isEmpty(value)) return null;
    return ValidationManager.parseDate(value, field);
  },
};
