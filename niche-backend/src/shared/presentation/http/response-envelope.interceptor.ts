import {
  Injectable,
  StreamableFile,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import { I18nService } from '../../i18n/i18n.service.js';
import { ApiResult, type SuccessBody } from './api-result.js';

/** Wraps every successful response in the shared `{ success, data, meta, message }` shape. */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly i18n: I18nService) {}

  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((value: unknown) => {
        if (value instanceof StreamableFile) return value;
        const result = value instanceof ApiResult ? value : new ApiResult(value);
        const body: SuccessBody = {
          success: true,
          data: result.data === undefined ? null : result.data,
          meta: result.meta,
          message: result.message ? this.i18n.t(result.message) : '',
        };
        return body;
      }),
    );
  }
}
