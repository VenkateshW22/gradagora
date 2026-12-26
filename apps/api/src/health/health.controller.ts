import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type {
  ApiError,
  HealthLiveResponse,
  HealthReadyResponse,
} from '@gradagora/contracts';
import type { Response } from 'express';
import { DatabaseService } from '../common/infra/database.service';
import { RedisService } from '../common/infra/redis.service';
import { Public } from '../common/decorators/public.decorator';
import {
  CORRELATION_ID_HEADER,
  getCorrelationId,
} from '../common/middleware/correlation-id.middleware';

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly database: DatabaseService,
    private readonly redis: RedisService,
  ) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe' })
  @ApiResponse({ status: 200, description: 'Service process is alive' })
  getLive(): HealthLiveResponse {
    return {
      status: 'ok',
      service: 'gradagora-api',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe checking PostgreSQL and Redis' })
  @ApiResponse({ status: 200, description: 'All dependencies are healthy' })
  @ApiResponse({ status: 503, description: 'One or more dependencies are unavailable' })
  async getReady(@Res({ passthrough: true }) res: Response): Promise<HealthReadyResponse | ApiError> {
    const [postgres, redis] = await Promise.all([
      this.database.ping(),
      this.redis.ping(),
    ]);

    const allHealthy = postgres.status === 'up' && redis.status === 'up';
    if (allHealthy) {
      res.status(HttpStatus.OK);
      return {
        status: 'ok',
        service: 'gradagora-api',
        timestamp: new Date().toISOString(),
        checks: { postgres, redis },
      };
    }

    const correlationId = getCorrelationId() ?? 'req_unknown';
    res.setHeader(CORRELATION_ID_HEADER, correlationId);
    res.status(HttpStatus.SERVICE_UNAVAILABLE);

    const unhealthy: string[] = [];
    if (postgres.status === 'down') unhealthy.push('postgres');
    if (redis.status === 'down') unhealthy.push('redis');

    return {
      statusCode: HttpStatus.SERVICE_UNAVAILABLE,
      error: 'SERVICE_UNAVAILABLE',
      message: `Dependencies unavailable: ${unhealthy.join(', ')}`,
      correlationId,
    };
  }
}
