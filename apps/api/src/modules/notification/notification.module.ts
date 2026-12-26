import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { DriveNotificationQueue } from './drive-notification.queue';
import { ConsoleEmailProvider, EMAIL_PROVIDER } from './email/email-provider';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';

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
      useClass: ConsoleEmailProvider,
    },
  ],
  exports: [NotificationService, DriveNotificationQueue],
})
export class NotificationModule {}
