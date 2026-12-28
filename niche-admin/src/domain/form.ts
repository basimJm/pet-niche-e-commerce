import type { MessageKey } from '@/i18n';
import { moneyInput, parseMoney } from './money';

export type Values = Record<string, unknown>;

export type FieldKind = 'text' | 'email' | 'tel' | 'password' | 'textarea' | 'number' | 'money' | 'select' | 'checkbox' | 'localized' | 'localizedArea' | 'markdown' | 'tags' | 'datetime';

export interface Rule {
  required?: boolean;
  min?: number;
  max?: number;
  maxLength?: number;
}

export type RuleCode = 'required' | 'min' | 'max' | 'maxLength';

export const getPath = (source: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], source);

/** Returns a copy of `source` with `path` ("name.ar") set to `value`. */
export function setPath(source: Values, path: string, value: unknown): Values {
  const [head, ...rest] = path.split('.') as [string, ...string[]];
  if (rest.length === 0) return { ...source, [head]: value };
  return { ...source, [head]: setPath((source[head] as Values | undefined) ?? {}, rest.join('.'), value) };
}

/** Checks one raw form value (text, number text or boolean) against its rule; returns the first broken rule. */
export function validateValue(value: unknown, rule: Rule = {}): RuleCode | null {
  const text = typeof value === 'string' ? value.trim() : '';
  const present = typeof value === 'boolean' ? true : text.length > 0 || (Array.isArray(value) && value.length > 0);
  if (rule.required && !present) return 'required';
  if (!present) return null;
  if (rule.maxLength !== undefined && text.length > rule.maxLength) return 'maxLength';
  const number = Number(text);
  if (rule.min !== undefined && number < rule.min) return 'min';
  if (rule.max !== undefined && number > rule.max) return 'max';
  return null;
}

export interface Option {
  value: string;
  label: string;
}

export interface FieldSpec {
  /** Dotted path in the request body, e.g. `name` or `seo.title`. Localized kinds hold `{ ar, en }`. */
  name: string;
  kind: FieldKind;
  label: MessageKey;
  rule?: Rule;
  options?: readonly Option[];
  hint?: MessageKey;
  /** Sent only when creating (e.g. a slug that is fixed afterwards). */
  createOnly?: boolean;
  /** Value of a new row's field (e.g. a checkbox that starts checked). */
  initial?: string | boolean;
}

export const isLocalizedKind = (kind: FieldKind): boolean => kind === 'localized' || kind === 'localizedArea' || kind === 'markdown';

/** Initial form values for a row (null for a new one): money as a decimal string, lists as comma text. */
export function toValues(fields: FieldSpec[], row: Values | null, fractionDigits: number): Values {
  let values: Values = {};
  for (const field of fields) {
    const raw = row ? getPath(row, field.name) : undefined;
    let value: unknown;
    if (isLocalizedKind(field.kind)) value = { ar: getPath(raw, 'ar') ?? '', en: getPath(raw, 'en') ?? '' };
    else if (field.kind === 'checkbox') value = raw === undefined ? Boolean(field.initial) : Boolean(raw);
    else if (field.kind === 'money') value = typeof raw === 'number' ? moneyInput(raw, fractionDigits) : '';
    else if (field.kind === 'tags') value = Array.isArray(raw) ? raw.join(', ') : '';
    else if (field.kind === 'datetime') value = typeof raw === 'string' ? raw.slice(0, 16) : '';
    else value = raw === undefined || raw === null ? String(field.initial ?? '') : String(raw);
    values = setPath(values, field.name, value);
  }
  return values;
}

function convert(field: FieldSpec, raw: unknown): { empty: boolean; value: unknown } {
  if (isLocalizedKind(field.kind)) {
    const ar = String(getPath(raw, 'ar')).trim();
    const en = String(getPath(raw, 'en')).trim();
    return { empty: !ar && !en, value: { ar, en } };
  }
  if (field.kind === 'checkbox') return { empty: false, value: Boolean(raw) };
  const text = String(raw).trim();
  if (text === '') return { empty: true, value: null };
  if (field.kind === 'number') return { empty: false, value: Number(text) };
  if (field.kind === 'money') return { empty: false, value: parseMoney(text) };
  if (field.kind === 'tags') return { empty: false, value: text.split(',').map((tag) => tag.trim()).filter(Boolean) };
  if (field.kind === 'datetime') return { empty: false, value: new Date(text).toISOString() };
  return { empty: false, value: text };
}

/** Request body from form values. Empty optional fields are left out on create and sent as null on update. */
export function toBody(fields: FieldSpec[], values: Values, mode: 'create' | 'update'): Values {
  let body: Values = {};
  for (const field of fields) {
    if (field.createOnly && mode === 'update') continue;
    const { empty, value } = convert(field, getPath(values, field.name));
    if (empty && mode === 'create') continue;
    body = setPath(body, field.name, empty ? null : value);
  }
  return body;
}

/** Rule check for every field; localized fields are checked per language as `name.ar` / `name.en`. */
export function validateForm(fields: FieldSpec[], values: Values): Record<string, RuleCode> {
  const errors: Record<string, RuleCode> = {};
  for (const field of fields) {
    const paths = isLocalizedKind(field.kind) ? [`${field.name}.ar`, `${field.name}.en`] : [field.name];
    for (const path of paths) {
      const code = validateValue(getPath(values, path), field.rule);
      if (code) errors[path] = code;
    }
  }
  return errors;
}
