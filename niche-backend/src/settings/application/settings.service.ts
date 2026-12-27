import { Injectable } from '@nestjs/common';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { AppError } from '../../shared/domain/app-error.js';
import { isSettingKey, SETTING_DEFINITIONS, type SettingKey } from '../domain/setting-definitions.js';
import { SettingsRepository } from './settings.repository.js';

export interface SettingView {
  key: SettingKey;
  value: number;
  default: number;
  min: number;
  max: number;
  description: string;
  updatedAt: Date | null;
}

/** Admin-editable values kept in the database; the env variable only provides the default. */
@Injectable()
export class SettingsService {
  constructor(
    private readonly config: AppConfig,
    private readonly repo: SettingsRepository,
  ) {}

  private defaultOf(key: SettingKey): number {
    return Number(this.config.get(SETTING_DEFINITIONS[key].env));
  }

  async get(key: SettingKey): Promise<number> {
    return (await this.repo.find(key))?.value ?? this.defaultOf(key);
  }

  async list(): Promise<SettingView[]> {
    const stored = new Map((await this.repo.findAll()).map((s) => [s.key, s]));
    return (Object.keys(SETTING_DEFINITIONS) as SettingKey[]).map((key) => {
      const definition = SETTING_DEFINITIONS[key];
      const row = stored.get(key);
      return {
        key,
        value: row?.value ?? this.defaultOf(key),
        default: this.defaultOf(key),
        min: definition.min,
        max: definition.max,
        description: definition.description,
        updatedAt: row?.updatedAt ?? null,
      };
    });
  }

  async update(key: string, value: number, adminId: string): Promise<SettingView> {
    if (!isSettingKey(key)) throw new AppError('RESOURCE_NOT_FOUND');
    const { min, max } = SETTING_DEFINITIONS[key];
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new AppError('VALIDATION_FAILED', { details: [{ field: 'value', rule: 'range' }] });
    }
    await this.repo.save(key, value, adminId);
    return (await this.list()).find((s) => s.key === key)!;
  }
}
