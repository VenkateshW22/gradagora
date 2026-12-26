import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import type { HealthDependencyStatus } from '@gradagora/contracts';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor(private readonly configService: ConfigService) {
    this.pool = new Pool({
      connectionString:
        this.configService.get<string>('DATABASE_URL') ??
        'postgresql://gradagora:gradagora_dev_password@localhost:5432/gradagora',
      connectionTimeoutMillis: 10000,
    });
  }

  getPool(): Pool {
    return this.pool;
  }

  async ping(): Promise<HealthDependencyStatus> {
    const start = Date.now();
    try {
      await this.pool.query('SELECT 1');
      return { status: 'up', latencyMs: Date.now() - start };
    } catch {
      return { status: 'down', latencyMs: Date.now() - start };
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
