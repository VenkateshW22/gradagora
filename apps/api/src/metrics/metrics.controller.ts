import { Controller, Get, Header, Headers, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { MetricsService } from './metrics.service';

@ApiTags('metrics')
@Public()
@Controller('metrics')
export class MetricsController {
  constructor(
    private readonly metricsService: MetricsService,
    private readonly configService: ConfigService,
  ) {}

  @Get()
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  @ApiOperation({ summary: 'Prometheus metrics exposition endpoint (NFR-OBS-02)' })
  async getMetrics(@Headers('authorization') authHeader?: string): Promise<string> {
    const requiredToken = this.configService.get<string>('METRICS_BEARER_TOKEN')?.trim();
    if (requiredToken) {
      if (!authHeader || authHeader !== `Bearer ${requiredToken}`) {
        throw new UnauthorizedException('Invalid or missing metrics bearer token');
      }
    }
    return this.metricsService.getMetrics();
  }
}
