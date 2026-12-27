import { Global, Module } from '@nestjs/common';
import { AppConfig } from '../../config/app-config.module.js';
import { Mailer } from '../../application/mailer.js';
import { LogMailer } from './log-mailer.js';
import { NodemailerMailer } from './nodemailer-mailer.js';

@Global()
@Module({
  providers: [
    {
      provide: Mailer,
      inject: [AppConfig],
      useFactory: (config: AppConfig): Mailer =>
        config.get('MAIL_DRIVER') === 'smtp' ? new NodemailerMailer(config) : new LogMailer(),
    },
  ],
  exports: [Mailer],
})
export class MailModule {}
