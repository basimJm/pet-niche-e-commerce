export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/** Port: sends one email. Implementations throw when the mail could not be handed to the server. */
export abstract class Mailer {
  abstract send(message: MailMessage): Promise<void>;
}
