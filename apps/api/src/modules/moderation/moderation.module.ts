import { Module, forwardRef } from '@nestjs/common';
import { RedisRateLimitGuard } from '../../common/guards/redis-rate-limit.guard';
import { DiscussionModule } from '../discussion/discussion.module';
import { IdentityModule } from '../identity/identity.module';
import { ModerationQueueService } from './moderation-queue.service';
import { ModerationController } from './moderation.controller';
import { ModerationService } from './moderation.service';

/**
 * ModerationModule (HLD Section 2)
 * Owned tables: content_flags, audit_logs
 * Boundary rule: Never query or mutate another module's tables directly.
 * Uses forwardRef() to preserve the exact 5-module layout (AGENTS.md Section 3).
 */
@Module({
  imports: [forwardRef(() => DiscussionModule), forwardRef(() => IdentityModule)],
  controllers: [ModerationController],
  providers: [ModerationService, ModerationQueueService, RedisRateLimitGuard],
  exports: [ModerationService, ModerationQueueService],
})
export class ModerationModule {}
