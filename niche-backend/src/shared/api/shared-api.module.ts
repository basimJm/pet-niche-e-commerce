import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module.js';

/** Endpoints common to every client (documented in both Swagger documents). */
@Module({ imports: [HealthModule] })
export class SharedApiModule {}
