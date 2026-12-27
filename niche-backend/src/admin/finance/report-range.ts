import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, Matches } from 'class-validator';
import { AppError } from '../../shared/domain/app-error.js';
import { dayRange, zonedDayStart, type Bucket } from '../../shared/domain/report-time.js';
import { PaginationQueryDto } from '../../shared/presentation/http/pagination-query.dto.js';

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;
const BUCKETS = ['day', 'week', 'month'] as const;

/** Local calendar days (`YYYY-MM-DD` in REPORT_TIMEZONE), both ends inclusive. */
export class DayRangeQuery {
  @ApiPropertyOptional({ example: '2026-01-01', description: 'First day (inclusive), in the report time zone.' })
  @IsOptional() @Matches(LOCAL_DATE) from?: string;
  @ApiPropertyOptional({ example: '2026-01-31', description: 'Last day (inclusive), in the report time zone.' })
  @IsOptional() @Matches(LOCAL_DATE) to?: string;
}

export class BucketQuery extends DayRangeQuery {
  @ApiPropertyOptional({ enum: BUCKETS, default: 'day' }) @IsOptional() @IsEnum(BUCKETS) bucket?: Bucket;
}

export class PagedDayRangeQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ example: '2026-01-01' }) @IsOptional() @Matches(LOCAL_DATE) from?: string;
  @ApiPropertyOptional({ example: '2026-01-31' }) @IsOptional() @Matches(LOCAL_DATE) to?: string;
}

const invalid = (field: string) => new AppError('VALIDATION_FAILED', { details: [{ field, rule: 'range' }] });

/** Both ends required: turns local days into a half-open UTC range. */
export function resolveRange(from: string, to: string, timeZone: string) {
  if (from > to) throw invalid('from');
  return dayRange(from, to, timeZone);
}

/** Either end may be missing (no bound on that side). */
export function resolveOptionalRange(from: string | undefined, to: string | undefined, timeZone: string) {
  if (from && to && from > to) throw invalid('from');
  return {
    from: from ? zonedDayStart(from, timeZone) : undefined,
    to: to ? dayRange(to, to, timeZone).to : undefined,
  };
}
