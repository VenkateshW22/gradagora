import { Module, forwardRef } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ModerationModule } from '../moderation/moderation.module';
import { AdminLifecycleController } from './admin/admin-lifecycle.controller';
import { AdminLifecycleService } from './admin/admin-lifecycle.service';
import { AuthController } from './auth/auth.controller';
import { OidcService } from './auth/oidc.service';
import { TokenService } from './auth/token.service';
import { UsersController } from './users/users.controller';
import { UsersService } from './users/users.service';

/**
 * IdentityModule (HLD Section 2)
 * Owned tables: users, student_profiles, refresh_tokens
 * Boundary rule: Never query or mutate another module's tables directly.
 * Uses ModerationService.logAuditEvent() via imported ModerationModule.
 */
@Module({
  imports: [JwtModule.register({}), forwardRef(() => ModerationModule)],
  controllers: [AuthController, UsersController, AdminLifecycleController],
  providers: [OidcService, TokenService, UsersService, AdminLifecycleService],
  exports: [UsersService, JwtModule],
})
export class IdentityModule {}
