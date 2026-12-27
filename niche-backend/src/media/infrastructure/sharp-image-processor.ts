import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { ImageProcessor, type ProcessedImage } from '../application/ports.js';

/** Re-encodes to WebP: auto-rotates, strips metadata (EXIF/GPS) and never upscales. */
@Injectable()
export class SharpImageProcessor extends ImageProcessor {
  async process(input: Buffer, sizes: { name: string; width: number }[]): Promise<ProcessedImage> {
    const meta = await sharp(input).rotate().metadata();
    const variants = await Promise.all(
      sizes.map(async ({ name, width }) => {
        const { data, info } = await sharp(input)
          .rotate()
          .resize({ width, withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer({ resolveWithObject: true });
        return { name, buffer: data, width: info.width, height: info.height };
      }),
    );
    const largest = variants.reduce((a, b) => (b.width > a.width ? b : a));
    return { width: meta.autoOrient?.width ?? largest.width, height: meta.autoOrient?.height ?? largest.height, variants };
  }
}
