import { Module } from '@nestjs/common';
import { RedisRateLimitGuard } from '../../common/guards/redis-rate-limit.guard';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';

@Module({
  controllers: [MediaController],
  providers: [MediaService, RedisRateLimitGuard],
  exports: [MediaService],
})
export class MediaModule {}
