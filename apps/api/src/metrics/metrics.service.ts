import { Injectable } from '@nestjs/common';
import { collectDefaultMetrics, Counter, Gauge, Histogram, Registry } from 'prom-client';
import {
  DriveNotificationQueue,
  NOTIFICATIONS_QUEUE_NAME,
} from '../modules/notification/drive-notification.queue';

@Injectable()
export class MetricsService {
  readonly registry: Registry;
  readonly httpRequestsTotal: Counter<'method' | 'route' | 'status_code'>;
  readonly httpRequestDurationSeconds: Histogram<'method' | 'route' | 'status_code'>;
  readonly bullmqQueueJobs: Gauge<'queue' | 'state'>;

  constructor(private readonly driveNotificationQueue: DriveNotificationQueue) {
    this.registry = new Registry();
    collectDefaultMetrics({ register: this.registry });

    this.httpRequestsTotal = new Counter({
      name: 'http_requests_total',
      help: 'Total number of HTTP requests handled by the API',
      labelNames: ['method', 'route', 'status_code'],
      registers: [this.registry],
    });

    this.httpRequestDurationSeconds = new Histogram({
      name: 'http_request_duration_seconds',
      help: 'HTTP request duration in seconds',
      labelNames: ['method', 'route', 'status_code'],
      buckets: [0.01, 0.025, 0.05, 0.1, 0.2, 0.5, 1, 2, 5],
      registers: [this.registry],
    });

    this.bullmqQueueJobs = new Gauge({
      name: 'bullmq_queue_jobs',
      help: 'Number of jobs in BullMQ queues by state',
      labelNames: ['queue', 'state'],
      registers: [this.registry],
    });
  }

  recordHttpRequest(method: string, route: string, statusCode: number, durationSeconds: number): void {
    const labels = {
      method: method.toUpperCase(),
      route,
      status_code: String(statusCode),
    };
    this.httpRequestsTotal.inc(labels);
    this.httpRequestDurationSeconds.observe(labels, durationSeconds);
  }

  async refreshQueueMetrics(): Promise<void> {
    const counts = await this.driveNotificationQueue.getJobCounts();
    if (!counts) {
      return;
    }
    this.bullmqQueueJobs.set({ queue: NOTIFICATIONS_QUEUE_NAME, state: 'waiting' }, counts.waiting);
    this.bullmqQueueJobs.set({ queue: NOTIFICATIONS_QUEUE_NAME, state: 'active' }, counts.active);
    this.bullmqQueueJobs.set({ queue: NOTIFICATIONS_QUEUE_NAME, state: 'failed' }, counts.failed);
    this.bullmqQueueJobs.set({ queue: NOTIFICATIONS_QUEUE_NAME, state: 'delayed' }, counts.delayed);
  }

  async getMetrics(): Promise<string> {
    await this.refreshQueueMetrics();
    return this.registry.metrics();
  }
}
