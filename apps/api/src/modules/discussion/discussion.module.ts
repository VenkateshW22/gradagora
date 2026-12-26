import { Module, forwardRef } from '@nestjs/common';
import { RedisRateLimitGuard } from '../../common/guards/redis-rate-limit.guard';
import { IdentityModule } from '../identity/identity.module';
import { MediaModule } from '../media/media.module';
import { ModerationModule } from '../moderation/moderation.module';
import { DiscussionController } from './discussion.controller';
import { DiscussionService } from './discussion.service';
import { PostgresSearchService, SEARCH_SERVICE } from './search/search.service';

/**
 * DiscussionModule (HLD Section 2)
 * Owned tables: companies, interview_posts, tags, post_tags, comments, votes, bookmarks
 * Boundary rule: Never query or mutate another module's tables directly.
 */
@Module({
  imports: [forwardRef(() => IdentityModule), forwardRef(() => ModerationModule), MediaModule],
  controllers: [DiscussionController],
  providers: [
    DiscussionService,
    RedisRateLimitGuard,
    {
      provide: SEARCH_SERVICE,
      useClass: PostgresSearchService,
    },
  ],
  exports: [DiscussionService],
})
export class DiscussionModule {}
