import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { Queue, Worker, type ConnectionOptions } from 'bullmq';
import { JsonLoggerService } from '../../common/logger/json-logger.service';
import {
  DRIVE_PUBLISHED_EVENT,
  type DrivePublishedEvent,
} from '../placement/events/drive-published.event';
import { NotificationService } from './notification.service';

export const NOTIFICATIONS_QUEUE_NAME = 'notifications-queue';

function parseRedisConnection(redisUrl: string): ConnectionOptions {
  try {
    const parsed = new URL(redisUrl);
    return {
      host: parsed.hostname || 'localhost',
      port: Number(parsed.port || 6379),
      password: parsed.password || undefined,
      maxRetriesPerRequest: null,
    };
  } catch {
    return { host: 'localhost', port: 6379, maxRetriesPerRequest: null };
  }
}

@Injectable()
export class DriveNotificationQueue implements OnModuleInit, OnModuleDestroy {
  private queue: Queue<DrivePublishedEvent> | null = null;
  private worker: Worker<DrivePublishedEvent> | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly notificationService: NotificationService,
    private readonly logger: JsonLoggerService,
  ) {}

  onModuleInit(): void {
    const redisUrl = this.configService.get<string>('REDIS_URL') ?? 'redis://localhost:6379';
    const connection = parseRedisConnection(redisUrl);

    try {
      this.queue = new Queue<DrivePublishedEvent>(NOTIFICATIONS_QUEUE_NAME, { connection });
      this.worker = new Worker<DrivePublishedEvent>(
        NOTIFICATIONS_QUEUE_NAME,
        async (job) => {
          const count = await this.notificationService.createDriveNotificationsForEligibleStudents(
            job.data,
          );
          this.logger.log('Processed DrivePublished notification job', {
            jobId: job.id,
            driveId: job.data.driveId,
            notifiedCount: count,
          });
          return count;
        },
        { connection },
      );

      this.worker.on('error', (err) => {
        this.logger.warn(`BullMQ worker error: ${err.message}`, DriveNotificationQueue.name);
      });
      this.queue.on('error', (err) => {
        this.logger.warn(`BullMQ queue error: ${err.message}`, DriveNotificationQueue.name);
      });
    } catch (err) {
      // NFR-REL-03: graceful degradation if Redis is unavailable at startup.
      this.logger.warn(
        `Failed to initialize BullMQ notifications queue: ${err instanceof Error ? err.message : 'unknown'}`,
        DriveNotificationQueue.name,
      );
    }
  }

  @OnEvent(DRIVE_PUBLISHED_EVENT)
  async handleDrivePublished(event: DrivePublishedEvent): Promise<void> {
    if (!this.queue) {
      this.logger.warn(
        'notifications-queue unavailable; skipping async drive notification enqueue',
        { driveId: event.driveId },
      );
      return;
    }

    try {
      await this.queue.add('drive-published', event, {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        removeOnComplete: true,
        removeOnFail: 100,
      });
      this.logger.log('Enqueued DrivePublished notification job', { driveId: event.driveId });
    } catch (err) {
      // NFR-REL-03: keep drive status transition successful even if Redis enqueue fails.
      this.logger.warn(
        `Failed to enqueue DrivePublished job: ${err instanceof Error ? err.message : 'unknown'}`,
        { driveId: event.driveId },
      );
    }
  }

  async getJobCounts(): Promise<{
    waiting: number;
    active: number;
    failed: number;
    delayed: number;
  } | null> {
    if (!this.queue) {
      return null;
    }
    try {
      const counts = await this.queue.getJobCounts('waiting', 'active', 'failed', 'delayed');
      return {
        waiting: counts.waiting ?? 0,
        active: counts.active ?? 0,
        failed: counts.failed ?? 0,
        delayed: counts.delayed ?? 0,
      };
    } catch {
      return null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([
      this.worker ? this.worker.close() : Promise.resolve(),
      this.queue ? this.queue.close() : Promise.resolve(),
    ]);
  }
}
