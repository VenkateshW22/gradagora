import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import { JsonLoggerService } from '../../../common/logger/json-logger.service';
import { UsersService } from '../../identity/users/users.service';
import { createEmailProvider } from '../notification.module';
import { ConsoleEmailProvider } from './email-provider';
import { SmtpEmailProvider } from './smtp-email-provider';

jest.mock('nodemailer', () => ({
  __esModule: true,
  default: {
    createTransport: jest.fn(),
  },
}));

describe('SmtpEmailProvider & factory', () => {
  const secretEmail = 'private.student@university.edu';
  const payload = {
    userId: '11111111-1111-4111-8111-111111111111',
    driveId: '22222222-2222-4222-8222-222222222222',
    companyName: 'Acme Cloud Systems',
    roleTitle: 'Platform SDE',
  };

  it('sends email via nodemailer without logging recipient email address', async () => {
    const sendMail = jest.fn().mockResolvedValue({ messageId: '<msg-123@smtp.local>' });
    (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail });

    const config = new ConfigService({
      SMTP_HOST: 'smtp.example.org',
      SMTP_PORT: '587',
      SMTP_SECURE: 'false',
      SMTP_USER: 'mailer',
      SMTP_PASS: 'secret',
      SMTP_FROM: 'GradAgora <noreply@university.edu>',
      WEB_APP_URL: 'https://gradagora.university.edu',
    });
    const usersService = {
      getEmailsByIds: jest.fn().mockResolvedValue(new Map([[payload.userId, secretEmail]])),
    } as unknown as UsersService;
    const logger = {
      log: jest.fn(),
      warn: jest.fn(),
    } as unknown as JsonLoggerService;

    const provider = new SmtpEmailProvider(config, usersService, logger);
    await provider.sendDriveAlert(payload);

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: secretEmail,
        from: 'GradAgora <noreply@university.edu>',
        subject: expect.stringContaining('Acme Cloud Systems'),
      }),
    );

    const logArgs = JSON.stringify((logger.log as jest.Mock).mock.calls);
    expect(logArgs).not.toContain(secretEmail);
    expect(logArgs).toContain(payload.userId);
    expect(logArgs).toContain('<msg-123@smtp.local>');
  });

  it('does not leak recipient email address in warning logs on SMTP failure', async () => {
    const smtpErr = Object.assign(new Error(`Rejected ${secretEmail}`), { code: 'ECONNECTION' });
    const sendMail = jest.fn().mockRejectedValue(smtpErr);
    (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail });

    const config = new ConfigService({ SMTP_HOST: 'smtp.example.org' });
    const usersService = {
      getEmailsByIds: jest.fn().mockResolvedValue(new Map([[payload.userId, secretEmail]])),
    } as unknown as UsersService;
    const logger = {
      log: jest.fn(),
      warn: jest.fn(),
    } as unknown as JsonLoggerService;

    const provider = new SmtpEmailProvider(config, usersService, logger);
    await expect(provider.sendDriveAlert(payload)).rejects.toThrow();

    const warnArgs = JSON.stringify((logger.warn as jest.Mock).mock.calls);
    expect(warnArgs).not.toContain(secretEmail);
    expect(warnArgs).toContain('ECONNECTION');
  });

  it('defaults to ConsoleEmailProvider when EMAIL_PROVIDER is not smtp', () => {
    const usersService = {} as UsersService;
    const logger = { log: jest.fn(), warn: jest.fn() } as unknown as JsonLoggerService;

    const consoleInstance = createEmailProvider(new ConfigService({}), usersService, logger);
    expect(consoleInstance).toBeInstanceOf(ConsoleEmailProvider);

    const smtpInstance = createEmailProvider(
      new ConfigService({ EMAIL_PROVIDER: 'smtp' }),
      usersService,
      logger,
    );
    expect(smtpInstance).toBeInstanceOf(SmtpEmailProvider);
  });
});
