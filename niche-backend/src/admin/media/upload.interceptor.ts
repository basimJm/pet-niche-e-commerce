import { Injectable, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import multer from 'multer';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { AppError } from '../../shared/domain/app-error.js';

export type UploadedRequest = Request & { file?: { buffer: Buffer } };

/**
 * Reads one in-memory `file` part. The hard cap is the larger of the image and video limits;
 * MediaService applies the exact per-kind limit after detecting the real type.
 */
@Injectable()
export class SingleFileInterceptor implements NestInterceptor {
  private readonly parser: ReturnType<ReturnType<typeof multer>['single']>;

  constructor(config: AppConfig) {
    const cap = Math.max(config.get('MEDIA_MAX_IMAGE_BYTES'), config.get('MEDIA_MAX_VIDEO_BYTES'));
    this.parser = multer({ storage: multer.memoryStorage(), limits: { fileSize: cap, files: 1, fields: 0 } }).single('file');
  }

  async intercept(context: ExecutionContext, next: CallHandler) {
    const http = context.switchToHttp();
    const request = http.getRequest<UploadedRequest>();
    await new Promise<void>((resolve, reject) => {
      this.parser(request, http.getResponse(), (error?: unknown) => {
        if (!error) return resolve();
        const code = (error as { code?: string }).code;
        reject(
          code === 'LIMIT_FILE_SIZE'
            ? new AppError('PAYLOAD_TOO_LARGE')
            : new AppError('VALIDATION_FAILED', { details: [{ field: 'file', rule: 'isDefined' }], cause: error }),
        );
      });
    });
    if (!request.file) {
      throw new AppError('VALIDATION_FAILED', { details: [{ field: 'file', rule: 'isDefined' }] });
    }
    return next.handle();
  }
}
