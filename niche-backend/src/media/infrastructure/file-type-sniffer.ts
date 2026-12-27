import { Injectable } from '@nestjs/common';
import { fileTypeFromBuffer } from 'file-type';
import { ContentSniffer } from '../application/ports.js';

@Injectable()
export class FileTypeSniffer extends ContentSniffer {
  async detect(input: Buffer) {
    return (await fileTypeFromBuffer(input))?.mime ?? null;
  }
}
