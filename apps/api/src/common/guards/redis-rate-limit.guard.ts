import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../decorators/current-user.decorator';
import { RedisService } from '../infra/redis.service';
import { JsonLoggerService } from '../logger/json-logger.service';

export const RATE_LIMIT_KEY = 'rateLimit';

export interface RateLimitOptions {
  limit: number;
  windowSeconds: number;
}

export const RateLimit = (limit: number, windowSeconds = 60) =>
  SetMetadata(RATE_LIMIT_KEY, { limit, windowSeconds } satisfies RateLimitOptions);

@Injectable()
export class RedisRateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
    private readonly logger: JsonLoggerService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!options) {
      return true;
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>();
    const actorKey = request.user?.userId ?? request.ip ?? 'anon';
    const routeKey = `${request.method}:${request.baseUrl}${request.path}`;
    const key = `rl:${actorKey}:${routeKey}`;

    try {
      const client = this.redis.getClient();
      if (client.status === 'wait' || client.status === 'close' || client.status === 'end') {
        await client.connect();
      }
      const count = await client.incr(key);
      if (count === 1) {
        await client.expire(key, options.windowSeconds);
      }
      if (count > options.limit) {
        throw new HttpException(
          `Rate limit exceeded. Max ${options.limit} requests per ${options.windowSeconds}s.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (err) {
      if (err instanceof HttpException) {
        throw err;
      }
      // NFR-REL-03: Graceful degradation if Redis is temporarily unavailable.
      this.logger.warn(
        `Rate limiter skipped due to Redis error: ${err instanceof Error ? err.message : 'unknown'}`,
        RedisRateLimitGuard.name,
      );
    }

    return true;
  }
}
