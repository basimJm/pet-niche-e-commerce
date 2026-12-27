/**
 * Port for delivering a one-time code. Implementations throw
 * AppError('OTP_DELIVERY_FAILED') on failure and AppError('VALIDATION_FAILED')
 * when the provider rejects the phone number.
 */
export abstract class OtpSender {
  abstract send(phone: string, code: string, context: { ip?: string }): Promise<void>;
}
