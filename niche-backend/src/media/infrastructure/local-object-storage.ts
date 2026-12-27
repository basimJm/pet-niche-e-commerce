import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { Injectable } from '@nestjs/common';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { ObjectStorage } from '../application/ports.js';

/** Development and test storage. Production uses R2 (enforced by the env schema). */
@Injectable()
export class LocalObjectStorage extends ObjectStorage {
  private readonly root: string;
  private readonly baseUrl: string;

  constructor(config: AppConfig) {
    super();
    this.root = resolve(config.get('STORAGE_LOCAL_DIR'));
    this.baseUrl = config.get('MEDIA_PUBLIC_BASE_URL').replace(/\/+$/, '');
  }

  private path(key: string) {
    const full = resolve(this.root, key);
    if (!full.startsWith(this.root + sep)) throw new Error('invalid object key');
    return full;
  }

  async put(key: string, body: Buffer) {
    const path = this.path(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
  }

  async delete(keys: string[]) {
    await Promise.all(keys.map((key) => rm(this.path(key), { force: true })));
  }

  publicUrl(key: string) {
    return `${this.baseUrl}/${key}`;
  }
}
