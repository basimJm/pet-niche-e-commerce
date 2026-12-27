import type { ErrorCode } from '../domain/error-codes.js';

export const VALIDATION_RULES = [
  'isDefined',
  'isNotEmpty',
  'isString',
  'isEmail',
  'isInt',
  'isNumber',
  'isBoolean',
  'isArray',
  'isObject',
  'isEnum',
  'isIn',
  'isMongoId',
  'isUrl',
  'isISO8601',
  'isPhone',
  'matches',
  'min',
  'max',
  'minLength',
  'maxLength',
  'arrayMinSize',
  'arrayMaxSize',
  'whitelistValidation',
  'nestedValidation',
  'invalid',
] as const;

export type ValidationRule = (typeof VALIDATION_RULES)[number];

export type MessageKey =
  | `error.${ErrorCode}`
  | `validation.${ValidationRule}`
  | 'common.ok';

/** Both languages must define every key; the compiler and a test enforce it. */
export type MessageCatalog = Record<MessageKey, string>;
