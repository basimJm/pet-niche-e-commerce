import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { RefreshTokenRepository } from '../application/refresh-token.repository.js';
import type { RefreshTokenRecord } from '../domain/audience.js';
import { RefreshTokenDoc, type RefreshTokenDocument } from './refresh-token.schema.js';

const toRecord = (doc: RefreshTokenDocument): RefreshTokenRecord => ({
  id: doc.id as string,
  audience: doc.audience,
  subjectId: doc.subjectId,
  family: doc.family,
  tokenHash: doc.tokenHash,
  expiresAt: doc.expiresAt,
  usedAt: doc.usedAt ?? undefined,
  revokedAt: doc.revokedAt ?? undefined,
});

@Injectable()
export class MongoRefreshTokenRepository extends RefreshTokenRepository {
  constructor(@InjectModel(RefreshTokenDoc.name) private readonly model: Model<RefreshTokenDoc>) {
    super();
  }

  async insert(data: Parameters<RefreshTokenRepository['insert']>[0]) {
    await this.model.create(data);
  }

  async findByHash(tokenHash: string) {
    const doc = await this.model.findOne({ tokenHash });
    return doc ? toRecord(doc) : null;
  }

  async consume(tokenHash: string, now: Date) {
    const doc = await this.model.findOneAndUpdate(
      {
        tokenHash,
        usedAt: { $exists: false },
        revokedAt: { $exists: false },
        expiresAt: { $gt: now },
      },
      { $set: { usedAt: now } },
      { returnDocument: 'after' },
    );
    return doc ? toRecord(doc) : null;
  }

  async revokeFamily(family: string, now: Date) {
    await this.model.updateMany({ family, revokedAt: { $exists: false } }, { $set: { revokedAt: now } });
  }

  async revokeAllForSubject(audience: 'customer' | 'admin', subjectId: string, now: Date) {
    await this.model.updateMany(
      { audience, subjectId, revokedAt: { $exists: false } },
      { $set: { revokedAt: now } },
    );
  }
}
