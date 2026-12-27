import { Injectable, ValidationPipe, type ValidationError } from '@nestjs/common';
import { AppError, type ErrorDetail } from '../../domain/app-error.js';
import { VALIDATION_RULES, type ValidationRule } from '../../i18n/message-keys.js';
import { I18nService } from '../../i18n/i18n.service.js';

function toRule(constraint: string): ValidationRule {
  return (VALIDATION_RULES as readonly string[]).includes(constraint)
    ? (constraint as ValidationRule)
    : 'invalid';
}

export function flattenValidationErrors(
  errors: ValidationError[],
  parent = '',
): { field: string; rule: string }[] {
  const out: { field: string; rule: string }[] = [];
  for (const error of errors) {
    const field = parent ? `${parent}.${error.property}` : error.property;
    for (const rule of Object.keys(error.constraints ?? {})) {
      out.push({ field, rule });
    }
    if (error.children?.length) {
      out.push(...flattenValidationErrors(error.children, field));
    }
  }
  return out;
}

/** Whitelisting, strict, auto-transforming pipe that reports localized per-field details. */
@Injectable()
export class AppValidationPipe extends ValidationPipe {
  constructor(i18n: I18nService) {
    super({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
      stopAtFirstError: false,
      exceptionFactory: (errors) => {
        const details: ErrorDetail[] = flattenValidationErrors(errors).map(
          ({ field, rule }) => {
            const known = toRule(rule);
            return { field, rule: known, message: i18n.t(`validation.${known}`, { field }) };
          },
        );
        return new AppError('VALIDATION_FAILED', { details });
      },
    });
  }
}
