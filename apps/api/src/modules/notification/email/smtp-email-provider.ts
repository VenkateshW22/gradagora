import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';
import { JsonLoggerService } from '../../../common/logger/json-logger.service';
import { UsersService } from '../../identity/users/users.service';
import type { DriveAlertEmailPayload, EmailProvider } from './email-provider';

/**
 * Production SMTP EmailProvider using Nodemailer (FR-3.4, NFR-SEC-02).
 * NEVER logs student email addresses or PII — logs only userId, driveId, messageId / errorCode.
 */
@Injectable()
export class SmtpEmailProvider implements EmailProvider {
  private readonly transporter: Transporter;
  private readonly fromAddress: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly usersService: UsersService,
    private readonly logger: JsonLoggerService,
  ) {
    const host = this.configService.get<string>('SMTP_HOST') ?? 'localhost';
    const port = Number(this.configService.get<string>('SMTP_PORT') ?? 587);
    const secureRaw = this.configService.get<string>('SMTP_SECURE');
    const secure = secureRaw ? secureRaw.toLowerCase() === 'true' : port === 465;
    const user = this.configService.get<string>('SMTP_USER')?.trim();
    const pass = this.configService.get<string>('SMTP_PASS')?.trim();

    this.fromAddress =
      this.configService.get<string>('SMTP_FROM')?.trim() ?? 'GradAgora <no-reply@gradagora.local>';

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      ...(user && pass ? { auth: { user, pass } } : {}),
    });
  }

  async sendDriveAlert(payload: DriveAlertEmailPayload): Promise<void> {
    const emails = await this.usersService.getEmailsByIds([payload.userId]);
    const recipient = emails.get(payload.userId);
    if (!recipient) {
      this.logger.warn('Skipped SMTP drive alert: recipient not found or inactive', {
        provider: 'smtp',
        userId: payload.userId,
        driveId: payload.driveId,
      });
      return;
    }

    const webAppUrl = (
      this.configService.get<string>('WEB_APP_URL') ?? 'http://localhost:3000'
    ).replace(/\/+$/, '');
    const driveUrl = `${webAppUrl}/drives/${payload.driveId}`;

    try {
      const info = await this.transporter.sendMail({
        from: this.fromAddress,
        to: recipient,
        subject: `New Eligible Drive: ${payload.companyName} — ${payload.roleTitle}`,
        text: [
          `Hello,`,
          ``,
          `You are eligible for ${payload.roleTitle} at ${payload.companyName}.`,
          `Review the job description, linked interview prep, and apply here: ${driveUrl}`,
          ``,
          `— GradAgora Placement Portal`,
        ].join('\n'),
      });

      this.logger.log('Dispatched drive eligibility alert email via SMTP', {
        provider: 'smtp',
        userId: payload.userId,
        driveId: payload.driveId,
        messageId: info.messageId ?? 'unknown',
      });
    } catch (err) {
      const errorCode =
        err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
          ? err.code
          : 'SMTP_ERROR';
      this.logger.warn('Failed to dispatch drive eligibility alert email via SMTP', {
        provider: 'smtp',
        userId: payload.userId,
        driveId: payload.driveId,
        errorCode,
      });
      throw err;
    }
  }
}
