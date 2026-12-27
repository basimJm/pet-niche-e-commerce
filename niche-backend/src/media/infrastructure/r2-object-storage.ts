import { DeleteObjectsCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { ObjectStorage } from '../application/ports.js';

/** Cloudflare R2 through its S3-compatible API. Object keys are unique, so objects are cached forever. */
@Injectable()
export class R2ObjectStorage extends ObjectStorage {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config: AppConfig) {
    super();
    this.client = new S3Client({
      region: config.get('R2_REGION'),
      endpoint: config.get('R2_ENDPOINT'),
      credentials: {
        accessKeyId: config.get('R2_ACCESS_KEY_ID')!,
        secretAccessKey: config.get('R2_SECRET_ACCESS_KEY')!,
      },
    });
    this.bucket = config.get('R2_BUCKET')!;
    this.baseUrl = config.get('MEDIA_PUBLIC_BASE_URL').replace(/\/+$/, '');
    this.timeoutMs = config.get('STORAGE_TIMEOUT_MS');
  }

  async put(key: string, body: Buffer, contentType: string) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
      { abortSignal: AbortSignal.timeout(this.timeoutMs) },
    );
  }

  async delete(keys: string[]) {
    if (!keys.length) return;
    const result = await this.client.send(
      new DeleteObjectsCommand({
        Bucket: this.bucket,
        Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
      }),
      { abortSignal: AbortSignal.timeout(this.timeoutMs) },
    );
    if (result.Errors?.length) throw new Error(`R2 delete failed for ${result.Errors.length} object(s)`);
  }

  publicUrl(key: string) {
    return `${this.baseUrl}/${key}`;
  }
}
