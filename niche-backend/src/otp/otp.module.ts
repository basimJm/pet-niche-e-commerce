import { Module } from '@nestjs/common';
import { AppConfig } from '../shared/config/app-config.module.js';
import { OtpSender } from './application/otp-sender.js';
import { OtpStore } from './application/otp-store.js';
import { OtpService } from './application/otp.service.js';
import { ArqamOtpSender } from './infrastructure/arqam-otp-sender.js';
import { NoopOtpSender } from './infrastructure/fixed-code-otp-sender.js';
import { RedisOtpStore } from './infrastructure/redis-otp-store.js';

@Module({
  providers: [
    OtpService,
    { provide: OtpStore, useClass: RedisOtpStore },
    ArqamOtpSender,
    NoopOtpSender,
    {
      provide: OtpSender,
      inject: [AppConfig, ArqamOtpSender, NoopOtpSender],
      useFactory: (config: AppConfig, arqam: ArqamOtpSender, noop: NoopOtpSender) =>
        config.get('OTP_FIXED_CODE_ENABLED') ? noop : arqam,
    },
  ],
  exports: [OtpService],
})
export class OtpModule {}
