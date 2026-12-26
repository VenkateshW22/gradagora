import { Module } from '@nestjs/common';
import { ModerationService } from './moderation.service';

/**
 * ModerationModule (HLD Section 2)
 * Owned tables: content_flags, audit_logs
 * Boundary rule: Never query or mutate another module's tables directly.
 */
@Module({
  providers: [ModerationService],
  exports: [ModerationService],
})
export class ModerationModule {}
