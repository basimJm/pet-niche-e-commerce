import { Injectable } from '@nestjs/common';
import { OtpSender } from '../application/otp-sender.js';

/** Development sender: nothing leaves the machine (the code is fixed by configuration). */
@Injectable()
export class NoopOtpSender extends OtpSender {
  async send(): Promise<void> {}
}
