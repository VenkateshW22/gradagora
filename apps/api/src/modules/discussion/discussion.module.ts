import { Module } from '@nestjs/common';

/**
 * DiscussionModule (HLD Section 2)
 * Owned tables: companies, interview_posts, tags, post_tags, comments, votes, bookmarks
 * Boundary rule: Never query or mutate another module's tables directly.
 */
@Module({})
export class DiscussionModule {}
