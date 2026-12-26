import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import type { HealthDependencyStatus } from '@gradagora/contracts';
import { JsonLoggerService } from '../logger/json-logger.service';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;

  constructor(
    private readonly configService: ConfigService,
    private readonly logger: JsonLoggerService,
  ) {
    const redisUrl =
      this.configService.get<string>('REDIS_URL') ?? 'redis://localhost:6379';

    this.client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });

    this.client.on('error', (err: Error) => {
      // NFR-REL-03: Graceful degradation — log without crashing the process.
      this.logger.warn(`Redis connection error: ${err.message}`, RedisService.name);
    });
  }

  getClient(): Redis {
    return this.client;
  }

  async ping(): Promise<HealthDependencyStatus> {
    const start = Date.now();
    try {
      if (this.client.status === 'wait' || this.client.status === 'close' || this.client.status === 'end') {
        await this.client.connect();
      }
      const reply = await this.client.ping();
      return {
        status: reply === 'PONG' ? 'up' : 'down',
        latencyMs: Date.now() - start,
      };
    } catch {
      return { status: 'down', latencyMs: Date.now() - start };
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }
}
