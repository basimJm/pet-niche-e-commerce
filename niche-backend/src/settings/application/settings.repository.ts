export interface StoredSetting {
  key: string;
  value: number;
  updatedAt: Date;
}

export abstract class SettingsRepository {
  abstract find(key: string): Promise<StoredSetting | null>;
  abstract findAll(): Promise<StoredSetting[]>;
  abstract save(key: string, value: number, updatedBy: string): Promise<StoredSetting>;
}
