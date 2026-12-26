import { Injectable } from '@nestjs/common';
import { JsonLoggerService } from '../../../common/logger/json-logger.service';

export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');

export interface DriveAlertEmailPayload {
  userId: string;
  driveId: string;
  companyName: string;
  roleTitle: string;
}

export interface EmailProvider {
  sendDriveAlert(payload: DriveAlertEmailPayload): Promise<void>;
}

/**
 * Development email provider (no SMTP credentials needed).
 * Never logs student emails or PII (NFR-SEC-02, AGENTS.md Section 4).
 */
@Injectable()
export class ConsoleEmailProvider implements EmailProvider {
  constructor(private readonly logger: JsonLoggerService) {}

  async sendDriveAlert(payload: DriveAlertEmailPayload): Promise<void> {
    this.logger.log('Dispatched drive eligibility alert email (dev mock)', {
      provider: 'console',
      userId: payload.userId,
      driveId: payload.driveId,
    });
  }
}
