import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RefreshTokenRepository } from './application/refresh-token.repository.js';
import { SessionService } from './application/session.service.js';
import { MongoRefreshTokenRepository } from './infrastructure/mongo-refresh-token.repository.js';
import { RefreshTokenDoc, RefreshTokenSchema } from './infrastructure/refresh-token.schema.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: RefreshTokenDoc.name, schema: RefreshTokenSchema }])],
  providers: [
    SessionService,
    { provide: RefreshTokenRepository, useClass: MongoRefreshTokenRepository },
  ],
  exports: [SessionService],
})
export class SessionsModule {}
