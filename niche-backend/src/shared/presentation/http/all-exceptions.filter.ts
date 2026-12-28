import { randomUUID } from 'node:crypto';
import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { AppConfig } from '../../config/app-config.module.js';
import { errorBodyProblem } from '../../swagger/api-data.js';
import { AppError, type ErrorDetail } from '../../domain/app-error.js';
import { VALIDATION_RULES, type ValidationRule } from '../../i18n/message-keys.js';
import type { ErrorCode } from '../../domain/error-codes.js';
import { I18nService } from '../../i18n/i18n.service.js';
import { currentRequestId } from '../../i18n/request-context.js';
import { ERROR_HTTP_STATUS } from './error-http-status.js';
import type { ErrorBody } from './api-result.js';

interface MappedError {
  code: ErrorCode;
  details: ErrorDetail[];
  params: Record<string, string | number>;
  retryAfterSeconds?: number;
}

const BODY_PARSER_TYPES: Record<string, ErrorCode> = {
  'entity.parse.failed': 'INVALID_JSON',
  'entity.too.large': 'PAYLOAD_TOO_LARGE',
  'encoding.unsupported': 'UNSUPPORTED_MEDIA_TYPE',
  'charset.unsupported': 'UNSUPPORTED_MEDIA_TYPE',
};

const STATUS_TO_CODE: Record<number, ErrorCode> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'ROUTE_NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

/**
 * Single place that turns any thrown value (domain errors, Nest HTTP
 * exceptions, body-parser errors, unknown routes, bugs) into the shared error
 * body. Messages always come from our catalogs, never from the thrown value,
 * so internal details and stack traces cannot leak.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly i18n: I18nService,
    private readonly config: AppConfig,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.adapterHost;
    const response = host.switchToHttp().getResponse();
    const mapped = this.map(exception);
    const status = ERROR_HTTP_STATUS[mapped.code];

    if (mapped.code === 'INTERNAL_ERROR') {
      this.logger.error(
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const params = {
      ...(mapped.retryAfterSeconds !== undefined
        ? { seconds: mapped.retryAfterSeconds }
        : {}),
      ...mapped.params,
    };
    const body: ErrorBody = {
      success: false,
      error: {
        code: mapped.code,
        message: this.i18n.t(`error.${mapped.code}`, params),
        details: mapped.details.map((d) => this.localizeDetail(d)),
      },
      requestId: currentRequestId() ?? randomUUID(),
    };

    // Test runs only: an error body that differs from the documented schema is itself reported as a failure.
    const problem = this.config.get('NODE_ENV') === 'test' ? errorBodyProblem(body) : null;
    if (problem) {
      this.logger.error(`error body differs from ErrorResponse: ${problem}`);
      httpAdapter.reply(response, { ...body, error: { ...body.error, code: 'INTERNAL_ERROR', details: [{ field: 'ErrorResponse', rule: 'response-contract', message: problem }] } }, 500);
      return;
    }

    if (mapped.retryAfterSeconds !== undefined) {
      httpAdapter.setHeader(response, 'Retry-After', String(mapped.retryAfterSeconds));
    }
    httpAdapter.reply(response, body, status);
  }

  private map(exception: unknown): MappedError {
    if (exception instanceof AppError) {
      return {
        code: exception.code,
        details: exception.details,
        params: exception.params,
        retryAfterSeconds: exception.retryAfterSeconds,
      };
    }
    // Nest wraps body-parser errors in an HttpException and keeps the original as `cause`.
    const parserCode = this.bodyParserCode(exception);
    if (parserCode) return { code: parserCode, details: [], params: {} };
    if (exception instanceof HttpException) {
      return {
        code: STATUS_TO_CODE[exception.getStatus()] ?? this.fallback(exception.getStatus()),
        details: [],
        params: {},
      };
    }
    return { code: 'INTERNAL_ERROR', details: [], params: {} };
  }

  private localizeDetail(detail: ErrorDetail): ErrorDetail {
    if (detail.message) return detail;
    const rule = (VALIDATION_RULES as readonly string[]).includes(detail.rule ?? '')
      ? (detail.rule as ValidationRule)
      : 'invalid';
    return {
      ...detail,
      message: this.i18n.t(`validation.${rule}`, { field: detail.field ?? '' }),
    };
  }

  private bodyParserCode(exception: unknown): ErrorCode | undefined {
    for (const candidate of [exception, (exception as { cause?: unknown } | null)?.cause]) {
      const type = (candidate as { type?: unknown } | null)?.type;
      if (typeof type === 'string' && type in BODY_PARSER_TYPES) {
        return BODY_PARSER_TYPES[type];
      }
    }
    return undefined;
  }

  private fallback(status: number): ErrorCode {
    return status >= 400 && status < 500 ? 'BAD_REQUEST' : 'INTERNAL_ERROR';
  }
}
