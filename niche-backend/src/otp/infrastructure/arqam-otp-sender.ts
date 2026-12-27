import { Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../../shared/config/app-config.module.js';
import { AppError } from '../../shared/domain/app-error.js';
import { OtpSender } from '../application/otp-sender.js';

// Errors raised before any byte reached the provider, so a retry cannot duplicate a send.
const CONNECT_PHASE_ERRORS = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ENETUNREACH',
  'UND_ERR_CONNECT_TIMEOUT',
]);

function isConnectPhaseError(error: unknown): boolean {
  const code = ((error as { cause?: { code?: string } })?.cause?.code ?? '') as string;
  return CONNECT_PHASE_ERRORS.has(code);
}

interface ArqamResponse {
  success?: boolean;
  errorCode?: string;
  errorMessage?: string;
}

@Injectable()
export class ArqamOtpSender extends OtpSender {
  private readonly logger = new Logger(ArqamOtpSender.name);

  constructor(private readonly config: AppConfig) {
    super();
  }

  async send(phone: string, code: string, context: { ip?: string }): Promise<void> {
    const url = `${this.config.get('ARQAM_BASE_URL').replace(/\/$/, '')}/sms/otp`;
    const body = JSON.stringify({
      phoneNumber: phone,
      otpCode: code,
      ...(context.ip ? { ipAddress: context.ip } : {}),
    });
    const retries = this.config.get('ARQAM_CONNECT_RETRIES');

    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': this.config.get('ARQAM_API_KEY') ?? '',
          },
          body,
          signal: AbortSignal.timeout(this.config.get('ARQAM_TIMEOUT_MS')),
        });
        const json = (await response.json().catch(() => ({}))) as ArqamResponse;
        if (response.ok && json.success !== false) return;
        this.fail(json.errorCode, response.status);
      } catch (error) {
        if (error instanceof AppError) throw error;
        // Timeouts and resets may have reached the provider: never retry those.
        if (attempt < retries && isConnectPhaseError(error)) continue;
        this.logger.error(`ARQAM request failed: ${(error as Error).name}`);
        throw new AppError('OTP_DELIVERY_FAILED', { cause: error });
      }
    }
  }

  private fail(errorCode: string | undefined, status: number): never {
    if (errorCode === 'INVALID_PHONE') {
      throw new AppError('VALIDATION_FAILED', { details: [{ field: 'phone', rule: 'isPhone' }] });
    }
    // INSUFFICIENT_CREDITS and similar are operator problems: log loudly, show a generic error.
    this.logger.error(`ARQAM rejected the request: status=${status} code=${errorCode ?? 'unknown'}`);
    throw new AppError('OTP_DELIVERY_FAILED');
  }
}
