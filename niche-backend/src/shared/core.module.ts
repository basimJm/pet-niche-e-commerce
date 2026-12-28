import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { RATE_LIMITER } from './application/rate-limiter.js';
import { PaginationService } from './application/pagination.service.js';
import { RedisRateLimiter } from './infrastructure/redis/redis-rate-limiter.js';
import { AllExceptionsFilter } from './presentation/http/all-exceptions.filter.js';
import { AppValidationPipe } from './presentation/http/app-validation.pipe.js';
import { RateLimitGuard } from './presentation/http/rate-limit.guard.js';
import { ResponseContractInterceptor } from './presentation/http/response-contract.interceptor.js';
import { ResponseEnvelopeInterceptor } from './presentation/http/response-envelope.interceptor.js';

/** Cross-cutting HTTP behavior applied to every route. */
@Global()
@Module({
  providers: [
    PaginationService,
    { provide: RATE_LIMITER, useClass: RedisRateLimiter },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_PIPE, useClass: AppValidationPipe },
    // Registered first so it sees the final envelope body, after the envelope interceptor has wrapped it.
    { provide: APP_INTERCEPTOR, useClass: ResponseContractInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
    { provide: APP_GUARD, useClass: RateLimitGuard },
  ],
  exports: [PaginationService],
})
export class CoreModule {}
