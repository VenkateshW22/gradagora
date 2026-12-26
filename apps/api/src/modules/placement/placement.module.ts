import { Module } from '@nestjs/common';
import { DiscussionModule } from '../discussion/discussion.module';
import { IdentityModule } from '../identity/identity.module';
import { MediaModule } from '../media/media.module';
import { ModerationModule } from '../moderation/moderation.module';
import { EligibilityEngineService } from './eligibility-engine.service';
import { PlacementController } from './placement.controller';
import { PlacementService } from './placement.service';

/**
 * PlacementModule (HLD Section 2)
 * Owned tables: crc_drives, drive_applications
 * Boundary rule: Never query student_profiles, companies, interview_posts, or audit_logs directly.
 */
@Module({
  imports: [IdentityModule, DiscussionModule, ModerationModule, MediaModule],
  controllers: [PlacementController],
  providers: [EligibilityEngineService, PlacementService],
  exports: [EligibilityEngineService, PlacementService],
})
export class PlacementModule {}
