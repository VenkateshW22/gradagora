import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { NotificationDto, NotificationListResponseDto } from '@gradagora/contracts';
import { DatabaseService } from '../../common/infra/database.service';
import { UsersService } from '../identity/users/users.service';
import type { DrivePublishedEvent } from '../placement/events/drive-published.event';
import { EMAIL_PROVIDER, type EmailProvider } from './email/email-provider';

const BATCH_SIZE = 200;

@Injectable()
export class NotificationService {
  constructor(
    private readonly database: DatabaseService,
    private readonly usersService: UsersService,
    @Inject(EMAIL_PROVIDER) private readonly emailProvider: EmailProvider,
  ) {}

  async listForUser(userId: string): Promise<NotificationListResponseDto> {
    const [rowsRes, countRes] = await Promise.all([
      this.database.getPool().query<{
        id: string;
        type: string;
        title: string;
        body: string;
        action_url: string | null;
        is_read: boolean;
        created_at: Date;
      }>(
        `
        SELECT id, type, title, body, action_url, is_read, created_at
        FROM notifications
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 30
        `,
        [userId],
      ),
      this.database.getPool().query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
        [userId],
      ),
    ]);

    const data: NotificationDto[] = rowsRes.rows.map((r) => ({
      id: r.id,
      type: r.type,
      title: r.title,
      body: r.body,
      actionUrl: r.action_url,
      isRead: r.is_read,
      createdAt: new Date(r.created_at).toISOString(),
    }));

    return {
      data,
      unreadCount: Number(countRes.rows[0]?.count ?? 0),
    };
  }

  async markAsRead(notificationId: string, userId: string): Promise<NotificationDto> {
    const res = await this.database.getPool().query<{
      id: string;
      type: string;
      title: string;
      body: string;
      action_url: string | null;
      is_read: boolean;
      created_at: Date;
    }>(
      `
      UPDATE notifications
      SET is_read = TRUE
      WHERE id = $1 AND user_id = $2
      RETURNING id, type, title, body, action_url, is_read, created_at
      `,
      [notificationId, userId],
    );

    const row = res.rows[0];
    if (!row) {
      throw new NotFoundException('Notification not found');
    }

    return {
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      actionUrl: row.action_url,
      isRead: row.is_read,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  /**
   * Processes a DrivePublished job in batches of 200 eligible students (FR-3.4).
   */
  async createDriveNotificationsForEligibleStudents(
    event: DrivePublishedEvent,
  ): Promise<number> {
    let offset = 0;
    let totalNotified = 0;
    const title = `New Eligible Drive: ${event.companyName}`;
    const body = `You are eligible for ${event.roleTitle} at ${event.companyName}. Check the drive details and apply before the deadline.`;
    const actionUrl = `/drives/${event.driveId}`;

    while (true) {
      const studentIds = await this.usersService.listEligibleStudentIdsBatch(
        event.rules,
        BATCH_SIZE,
        offset,
      );
      if (studentIds.length === 0) {
        break;
      }

      for (const studentId of studentIds) {
        await this.database.getPool().query(
          `
          INSERT INTO notifications (user_id, type, title, body, action_url)
          VALUES ($1, 'NEW_ELIGIBLE_DRIVE', $2, $3, $4)
          `,
          [studentId, title, body, actionUrl],
        );

        await this.emailProvider.sendDriveAlert({
          userId: studentId,
          driveId: event.driveId,
          companyName: event.companyName,
          roleTitle: event.roleTitle,
        });
        totalNotified += 1;
      }

      if (studentIds.length < BATCH_SIZE) {
        break;
      }
      offset += BATCH_SIZE;
    }

    return totalNotified;
  }
}
