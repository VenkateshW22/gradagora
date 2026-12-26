import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JsonLoggerService } from '../../common/logger/json-logger.service';
import { IdentityModule } from '../identity/identity.module';
import { UsersService } from '../identity/users/users.service';
import { DriveNotificationQueue } from './drive-notification.queue';
import { ConsoleEmailProvider, EMAIL_PROVIDER } from './email/email-provider';
import { SmtpEmailProvider } from './email/smtp-email-provider';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';

export function createEmailProvider(
  configService: ConfigService,
  usersService: UsersService,
  logger: JsonLoggerService,
) {
  const mode = (configService.get<string>('EMAIL_PROVIDER') ?? 'console').trim().toLowerCase();
  if (mode === 'smtp') {
    return new SmtpEmailProvider(configService, usersService, logger);
  }
  return new ConsoleEmailProvider(logger);
}

/**
 * NotificationModule (HLD Section 2)
 * Owned tables: notifications (per LLD Section 1.6)
 * Boundary rule: Leaf consumer — never query or mutate another module's tables directly.
 */
@Module({
  imports: [IdentityModule],
  controllers: [NotificationController],
  providers: [
    NotificationService,
    DriveNotificationQueue,
    {
      provide: EMAIL_PROVIDER,
      useFactory: createEmailProvider,
      inject: [ConfigService, UsersService, JsonLoggerService],
    },
  ],
  exports: [NotificationService, DriveNotificationQueue],
})
export class NotificationModule {}
