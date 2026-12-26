import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  AuditLogQueryDtoSchema,
  CreateFlagDtoSchema,
  ResolveFlagDtoSchema,
  type AuditLogItemDto,
  type AuditLogQueryDto,
  type CreateFlagDto,
  type FlagResponseDto,
  type ModerationQueueResponseDto,
  type PaginatedResponse,
  type ResolveFlagDto,
} from '@gradagora/contracts';
import type { Request } from 'express';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RateLimit, RedisRateLimitGuard } from '../../common/guards/redis-rate-limit.guard';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ModerationQueueService } from './moderation-queue.service';

@ApiTags('moderation')
@ApiBearerAuth()
@Controller()
export class ModerationController {
  constructor(private readonly moderationQueueService: ModerationQueueService) {}

  @Post('flags')
  @UseGuards(RedisRateLimitGuard)
  @RateLimit(10, 60)
  @ApiOperation({ summary: 'Flag a post or comment for moderator review (FR-4.1)' })
  @ApiResponse({ status: 201, description: 'Flag created' })
  @ApiResponse({ status: 409, description: 'Duplicate open flag by the same reporter' })
  async createFlag(
    @Body(new ZodValidationPipe(CreateFlagDtoSchema)) body: CreateFlagDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<{ data: FlagResponseDto }> {
    const data = await this.moderationQueueService.createFlag(body, actor);
    return { data };
  }

  @Get('moderation/queue')
  @Roles('FACULTY', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Get paginated OPEN flags and PENDING_REVIEW posts' })
  async getQueue(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ): Promise<ModerationQueueResponseDto> {
    return this.moderationQueueService.getModerationQueue(
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
  }

  @Patch('moderation/flags/:id')
  @Roles('FACULTY', 'SUPER_ADMIN')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve a content flag and optionally hide/archive the content' })
  @ApiResponse({ status: 409, description: 'Flag already resolved' })
  async resolveFlag(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(ResolveFlagDtoSchema)) body: ResolveFlagDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<{ data: FlagResponseDto }> {
    const data = await this.moderationQueueService.resolveFlag(id, body, actor, req.ip ?? null);
    return { data };
  }

  @Get('admin/audit-logs')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Paginated, filterable immutable audit trail (FR-4.2)' })
  async listAuditLogs(
    @Query(new ZodValidationPipe(AuditLogQueryDtoSchema)) query: AuditLogQueryDto,
  ): Promise<PaginatedResponse<AuditLogItemDto>> {
    return this.moderationQueueService.listAuditLogs(query);
  }
}
