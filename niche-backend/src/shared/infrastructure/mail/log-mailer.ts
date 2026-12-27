import { Injectable, Logger } from '@nestjs/common';
import { Mailer, type MailMessage } from '../../application/mailer.js';

/** Dev and test driver: records the mail in the log and sends nothing. */
@Injectable()
export class LogMailer extends Mailer {
  private readonly logger = new Logger(LogMailer.name);
  readonly sent: MailMessage[] = [];

  async send(message: MailMessage): Promise<void> {
    this.sent.push(message);
    this.logger.log({ to: message.to, subject: message.subject }, 'mail not sent (MAIL_DRIVER=log)');
  }
}
