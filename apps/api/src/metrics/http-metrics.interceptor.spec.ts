import { CallHandler, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { lastValueFrom, of } from 'rxjs';
import { HttpMetricsInterceptor, resolveMetricRoute } from './http-metrics.interceptor';
import { MetricsService } from './metrics.service';

describe('HttpMetricsInterceptor', () => {
  it('normalizes matched route patterns and falls back to UNMATCHED for unknown paths', () => {
    expect(
      resolveMetricRoute({
        baseUrl: '/api/v1',
        route: { path: '/posts/:id' },
      } as unknown as Request),
    ).toBe('/api/v1/posts/:id');

    expect(
      resolveMetricRoute({
        baseUrl: '',
        originalUrl: '/wp-login.php?scan=1',
      } as unknown as Request),
    ).toBe('UNMATCHED');
  });

  it('records HTTP request count and duration via MetricsService', async () => {
    const metricsService = {
      recordHttpRequest: jest.fn(),
    } as unknown as MetricsService;
    const interceptor = new HttpMetricsInterceptor(metricsService);

    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'GET',
          baseUrl: '/api/v1',
          route: { path: '/posts' },
        }),
        getResponse: () => ({ statusCode: 200 }),
      }),
    } as unknown as ExecutionContext;
    const next: CallHandler = { handle: () => of({ ok: true }) };

    await lastValueFrom(interceptor.intercept(context, next));

    expect(metricsService.recordHttpRequest).toHaveBeenCalledWith(
      'GET',
      '/api/v1/posts',
      200,
      expect.any(Number),
    );
  });
});
