import { Global, Injectable, Logger, Module, type OnApplicationBootstrap } from '@nestjs/common';
import { InjectConnection, MongooseModule } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { UNIT_OF_WORK } from '../../application/unit-of-work.js';
import { AppConfig } from '../../config/app-config.module.js';
import { MongoUnitOfWork } from './mongo-unit-of-work.js';

/** Multi-document transactions need a replica set; refuse to boot without one. */
@Injectable()
export class MongoReplicaSetCheck implements OnApplicationBootstrap {
  private readonly logger = new Logger(MongoReplicaSetCheck.name);

  constructor(
    @InjectConnection() private readonly connection: Connection,
    private readonly config: AppConfig,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const hello = await this.connection.db!.admin().command({ hello: 1 });
    if (!hello.setName) {
      const message =
        'MongoDB is not running as a replica set, so transactions are unavailable. See README.md ("MongoDB replica set").';
      if (this.config.get('MONGODB_REQUIRE_REPLICA_SET')) throw new Error(message);
      this.logger.warn(message);
    }
  }
}

@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        uri: config.get('MONGODB_URI'),
        serverSelectionTimeoutMS: config.get('MONGODB_SERVER_SELECTION_TIMEOUT_MS'),
      }),
    }),
  ],
  providers: [MongoReplicaSetCheck, { provide: UNIT_OF_WORK, useClass: MongoUnitOfWork }],
  exports: [UNIT_OF_WORK],
})
export class MongoModule {}
