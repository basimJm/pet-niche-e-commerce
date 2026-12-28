import { Injectable, Logger, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { appendFileSync } from 'node:fs';
import type { Response } from 'express';
import { map, type Observable } from 'rxjs';
import { AppConfig } from '../../config/app-config.module.js';
import { AppError } from '../../domain/app-error.js';
import { envelope, RESPONSE_CONTRACT, type ResponseContract } from '../../swagger/api-data.js';

/**
 * Test runs only (NODE_ENV=test): fails any success response that differs from the schema
 * declared with `@ApiData`, or an operation that declares none. Never active elsewhere.
 * When CONTRACT_COVERAGE_FILE is set, each checked operation is appended to that file.
 */
@Injectable()
export class ResponseContractInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ResponseContractInterceptor.name);

  constructor(
    private readonly config: AppConfig,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (this.config.get('NODE_ENV') !== 'test' || context.getType() !== 'http') return next.handle();
    const operation = `${context.getClass().name}.${context.getHandler().name}`;
    // Optional narrowing while a team is still adding schemas: CONTRACT_ONLY=CustomerCart,AdminOrders checks only those controllers.
    const only = process.env.CONTRACT_ONLY?.split(',').filter(Boolean);
    if (only?.length && !only.some((prefix) => operation.startsWith(prefix))) return next.handle();
    const contract = this.reflector.get<ResponseContract | undefined>(RESPONSE_CONTRACT, context.getHandler());
    return next.handle().pipe(
      map((body: unknown) => {
        if (!contract) throw this.fail(operation, 'no @ApiData response schema');
        const status = context.switchToHttp().getResponse<Response>().statusCode;
        if (status !== contract.status) throw this.fail(operation, `status ${status}, schema says ${contract.status}`);
        const result = envelope(contract.data, contract.meta).safeParse(JSON.parse(JSON.stringify(body)));
        if (!result.success) throw this.fail(operation, JSON.stringify(result.error.issues.slice(0, 5)));
        if (process.env.CONTRACT_COVERAGE_FILE) appendFileSync(process.env.CONTRACT_COVERAGE_FILE, `${operation}\n`);
        return body;
      }),
    );
  }

  private fail(operation: string, reason: string): Error {
    this.logger.error(`response contract violated: ${operation}: ${reason}`);
    return new AppError('INTERNAL_ERROR', { details: [{ field: operation, rule: 'response-contract', message: reason }] });
  }
}
