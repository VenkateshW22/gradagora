import { HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { DatabaseService } from '../common/infra/database.service';
import { RedisService } from '../common/infra/redis.service';
import { HealthController } from './health.controller';

function createMockResponse() {
  return {
    status: jest.fn().mockReturnThis(),
    setHeader: jest.fn(),
  } as unknown as Response;
}

describe('HealthController', () => {
  it('returns ok for /health/live', () => {
    const controller = new HealthController({} as DatabaseService, {} as RedisService);
    const result = controller.getLive();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('gradagora-api');
  });

  it('returns 200 when both PostgreSQL and Redis are up', async () => {
    const db = { ping: jest.fn().mockResolvedValue({ status: 'up', latencyMs: 2 }) };
    const redis = { ping: jest.fn().mockResolvedValue({ status: 'up', latencyMs: 1 }) };
    const controller = new HealthController(
      db as unknown as DatabaseService,
      redis as unknown as RedisService,
    );
    const res = createMockResponse();

    const body = await controller.getReady(res);
    expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(body).toMatchObject({
      status: 'ok',
      checks: {
        postgres: { status: 'up' },
        redis: { status: 'up' },
      },
    });
  });

  it('returns 503 RFC 7807 error when a dependency is down', async () => {
    const db = { ping: jest.fn().mockResolvedValue({ status: 'up', latencyMs: 2 }) };
    const redis = { ping: jest.fn().mockResolvedValue({ status: 'down', latencyMs: 5 }) };
    const controller = new HealthController(
      db as unknown as DatabaseService,
      redis as unknown as RedisService,
    );
    const res = createMockResponse();

    const body = await controller.getReady(res);
    expect(res.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(body).toMatchObject({
      statusCode: 503,
      error: 'SERVICE_UNAVAILABLE',
      message: 'Dependencies unavailable: redis',
    });
  });
});
