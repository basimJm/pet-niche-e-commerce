import { Controller, Get, Inject, Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  HealthCheck,
  HealthCheckService,
  HealthIndicatorService,
  TerminusModule,
  type HealthIndicatorResult,
} from '@nestjs/terminus';
import { Module } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { Connection } from 'mongoose';
import { SearchModule } from '../../../search/search.module.js';
import { SearchSyncStatus } from '../../../search/application/search-sync-status.js';
import { z } from 'zod';
import { ApiData } from '../../swagger/api-data.js';
import { REDIS } from '../../infrastructure/redis/redis.module.js';
import { SkipRateLimit } from '../../presentation/http/rate-limit.guard.js';

@Injectable()
export class DependencyIndicators {
  constructor(
    private readonly indicators: HealthIndicatorService,
    @InjectConnection() private readonly mongo: Connection,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async mongodb(): Promise<HealthIndicatorResult> {
    const indicator = this.indicators.check('mongodb');
    try {
      const hello = await this.mongo.db!.admin().command({ hello: 1 });
      return hello.setName
        ? indicator.up({ replicaSet: hello.setName })
        : indicator.down({ message: 'not a replica set' });
    } catch {
      return indicator.down({ message: 'unreachable' });
    }
  }

  async redisServer(): Promise<HealthIndicatorResult> {
    const indicator = this.indicators.check('redis');
    try {
      await this.redis.ping();
      return indicator.up();
    } catch {
      return indicator.down({ message: 'unreachable' });
    }
  }
}

const indicators = z.record(z.string(), z.looseObject({ status: z.enum(['up', 'down']) }));
const READY = z.strictObject({
  status: z.enum(['ok', 'error', 'shutting_down']),
  info: indicators.optional(),
  error: indicators.optional(),
  details: indicators,
  searchSync: z.strictObject({
    status: z.enum(['ok', 'degraded']),
    engine: z.enum(['up', 'down']),
    pendingEvents: z.number().int(),
    inFlightEvents: z.number().int(),
    failedEvents: z.number().int(),
    oldestUnprocessedSeconds: z.number(),
    lagWarnSeconds: z.number(),
    lastReconcile: z.strictObject({ at: z.string(), missing: z.number().int(), outdated: z.number().int(), extra: z.number().int(), fixed: z.number().int() }).nullable(),
  }),
});

@ApiTags('Health')
@SkipRateLimit()
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly deps: DependencyIndicators,
    private readonly sync: SearchSyncStatus,
  ) {}

  @Get()
  @ApiData(z.strictObject({ status: z.literal('ok'), uptimeSeconds: z.number().int() }))
  @ApiOperation({ summary: 'Liveness: the process is up.' })
  live() {
    return { status: 'ok', uptimeSeconds: Math.round(process.uptime()) };
  }

  @Get('ready')
  @ApiData(READY)
  @HealthCheck()
  @ApiOperation({
    summary:
      'Readiness: MongoDB (replica set) and Redis are reachable. Also reports search sync (`searchSync`), which can be degraded without failing readiness.',
  })
  async ready() {
    const result = await this.health.check([() => this.deps.mongodb(), () => this.deps.redisServer()]);
    return { ...result, searchSync: await this.sync.get() };
  }
}

@Module({
  imports: [TerminusModule, SearchModule],
  controllers: [HealthController],
  providers: [DependencyIndicators],
})
export class HealthModule {}
