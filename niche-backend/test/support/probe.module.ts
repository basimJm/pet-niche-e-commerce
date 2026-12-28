import { Body, Controller, Get, Module, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { ApiData } from '../../src/shared/swagger/api-data.js';
import { IsInt, IsString, Min } from 'class-validator';
import { AppError } from '../../src/shared/domain/app-error.js';
import { PaginationQueryDto } from '../../src/shared/presentation/http/pagination-query.dto.js';
import { paginated } from '../../src/shared/presentation/http/api-result.js';
import { PaginationService } from '../../src/shared/application/pagination.service.js';
import { RateLimit } from '../../src/shared/presentation/http/rate-limit.guard.js';

class ProbeDto {
  @IsString() name!: string;
  @IsInt() @Min(1) qty!: number;
}

/** Test-only routes exercising the cross-cutting HTTP behavior. */
@Controller('probe')
class ProbeController {
  constructor(private readonly pagination: PaginationService) {}

  @Post('validate')
  @ApiData(z.unknown(), { status: 201, meta: z.looseObject({}) })
  validate(@Body() dto: ProbeDto) {
    return dto;
  }

  @Get('boom')
  @ApiData(z.unknown(), { status: 200, meta: z.looseObject({}) })
  boom(): never {
    throw new Error('secret db password leaked: hunter2');
  }

  @Get('domain')
  @ApiData(z.unknown(), { status: 200, meta: z.looseObject({}) })
  domain(): never {
    throw new AppError('RESOURCE_NOT_FOUND');
  }

  @Get('list')
  @ApiData(z.unknown(), { status: 200, meta: z.looseObject({}) })
  list(@Query() query: PaginationQueryDto) {
    const page = this.pagination.resolve(query);
    return paginated([{ id: 1 }], this.pagination.meta(page, 41));
  }

  @Get('otp-limited')
  @ApiData(z.unknown(), { status: 200, meta: z.looseObject({}) })
  @RateLimit('OTP')
  limited() {
    return { ok: true };
  }
}

@Module({ controllers: [ProbeController] })
export class ProbeModule {}
