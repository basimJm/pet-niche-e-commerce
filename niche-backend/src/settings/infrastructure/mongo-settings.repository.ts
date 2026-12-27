import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { SettingsRepository, type StoredSetting } from '../application/settings.repository.js';
import { SettingDoc } from './setting.schema.js';

type Raw = { key: string; value: number; updatedAt: Date };
const toStored = (raw: Raw): StoredSetting => ({ key: raw.key, value: raw.value, updatedAt: raw.updatedAt });

@Injectable()
export class MongoSettingsRepository extends SettingsRepository {
  constructor(@InjectModel(SettingDoc.name) private readonly model: Model<SettingDoc>) {
    super();
  }

  async find(key: string) {
    const raw = await this.model.findOne({ key }).lean<Raw>();
    return raw ? toStored(raw) : null;
  }

  async findAll() {
    return (await this.model.find().lean<Raw[]>()).map(toStored);
  }

  async save(key: string, value: number, updatedBy: string) {
    const raw = await this.model
      .findOneAndUpdate({ key }, { $set: { value, updatedBy } }, { upsert: true, returnDocument: 'after' })
      .lean<Raw>();
    return toStored(raw!);
  }
}
