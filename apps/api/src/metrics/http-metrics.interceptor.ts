import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { MetricsService } from './metrics.service';

/**
 * Normalizes route labels to prevent Prometheus cardinality explosion.
 * Falls back to 'UNMATCHED' when Express has no matched route pattern (e.g. 404 scanner URLs).
 */
export function resolveMetricRoute(req: Request): string {
  const routePath = (req.route as { path?: unknown } | undefined)?.path;
  if (typeof routePath === 'string' && routePath.length > 0) {
    const base = req.baseUrl ?? '';
    return `${base}${routePath}` || '/';
  }
  return 'UNMATCHED';
}

@Injectable()
export class HttpMetricsInterceptor implements NestInterceptor {
  constructor(private readonly metricsService: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const startNs = process.hrtime.bigint();

    return next.handle().pipe(
      finalize(() => {
        const route = resolveMetricRoute(req);
        if (route.endsWith('/metrics')) {
          return;
        }
        const durationSeconds = Number(process.hrtime.bigint() - startNs) / 1e9;
        this.metricsService.recordHttpRequest(req.method, route, res.statusCode, durationSeconds);
      }),
    );
  }
}
