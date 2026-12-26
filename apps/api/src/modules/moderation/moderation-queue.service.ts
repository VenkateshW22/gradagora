import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import type {
  AuditLogItemDto,
  AuditLogQueryDto,
  CreateFlagDto,
  FlagEntityType,
  FlagReason,
  FlagResponseDto,
  FlagStatus,
  ModerationQueueItemDto,
  ModerationQueueResponseDto,
  PaginatedResponse,
  ResolveFlagDto,
  UserRole,
} from '@gradagora/contracts';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../common/infra/database.service';
import { DiscussionService } from '../discussion/discussion.service';
import { UsersService } from '../identity/users/users.service';
import { ModerationService } from './moderation.service';

interface RawFlagRow {
  id: string;
  reporter_id: string;
  entity_type: FlagEntityType;
  entity_id: string;
  reason: FlagReason;
  details: string | null;
  status: FlagStatus;
  resolved_by: string | null;
  resolution_note: string | null;
  created_at: Date;
  resolved_at: Date | null;
}

@Injectable()
export class ModerationQueueService {
  constructor(
    private readonly database: DatabaseService,
    private readonly moderationService: ModerationService,
    @Inject(forwardRef(() => DiscussionService))
    private readonly discussionService: DiscussionService,
    @Inject(forwardRef(() => UsersService))
    private readonly usersService: UsersService,
  ) {}

  private toFlagDto(row: RawFlagRow): FlagResponseDto {
    return {
      id: row.id,
      entityType: row.entity_type,
      entityId: row.entity_id,
      reason: row.reason,
      details: row.details,
      status: row.status,
      reporterId: row.reporter_id,
      resolvedBy: row.resolved_by,
      resolutionNote: row.resolution_note,
      createdAt: new Date(row.created_at).toISOString(),
      resolvedAt: row.resolved_at ? new Date(row.resolved_at).toISOString() : null,
    };
  }

  async createFlag(dto: CreateFlagDto, actor: AuthenticatedUser): Promise<FlagResponseDto> {
    const preview = await this.discussionService.getEntityPreview(dto.entityType, dto.entityId);
    if (!preview.exists) {
      throw new NotFoundException(`${dto.entityType} not found`);
    }

    const client = await this.database.getPool().connect();
    try {
      await client.query('BEGIN');

      const dupCheck = await client.query<{ id: string }>(
        `
        SELECT id
        FROM content_flags
        WHERE reporter_id = $1
          AND entity_type = $2
          AND entity_id = $3
          AND status = 'OPEN'::flag_status
        LIMIT 1
        `,
        [actor.userId, dto.entityType, dto.entityId],
      );

      if (dupCheck.rows[0]) {
        await client.query('ROLLBACK');
        throw new ConflictException(
          'You already have an open flag on this item awaiting moderator review',
        );
      }

      const insertRes = await client.query<RawFlagRow>(
        `
        INSERT INTO content_flags (reporter_id, entity_type, entity_id, reason, details, status)
        VALUES ($1, $2, $3, $4::flag_reason, $5, 'OPEN'::flag_status)
        RETURNING id, reporter_id, entity_type, entity_id, reason, details, status, resolved_by, resolution_note, created_at, resolved_at
        `,
        [actor.userId, dto.entityType, dto.entityId, dto.reason, dto.details ?? null],
      );

      await client.query('COMMIT');
      return this.toFlagDto(insertRes.rows[0]!);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async getModerationQueue(page = 1, limit = 20): Promise<ModerationQueueResponseDto> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const offset = (safePage - 1) * safeLimit;

    const [countRes, flagsRes, pendingPosts] = await Promise.all([
      this.database.getPool().query<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM content_flags WHERE status = 'OPEN'::flag_status`,
      ),
      this.database.getPool().query<RawFlagRow>(
        `
        SELECT id, reporter_id, entity_type, entity_id, reason, details, status, resolved_by, resolution_note, created_at, resolved_at
        FROM content_flags
        WHERE status = 'OPEN'::flag_status
        ORDER BY created_at ASC
        LIMIT $1 OFFSET $2
        `,
        [safeLimit, offset],
      ),
      this.discussionService.listPendingReviewPosts(),
    ]);

    const reporterNames = await this.usersService.getDisplayNamesByIds(
      flagsRes.rows.map((r) => r.reporter_id),
    );

    const enrichedFlags: ModerationQueueItemDto[] = await Promise.all(
      flagsRes.rows.map(async (row) => {
        const preview = await this.discussionService.getEntityPreview(
          row.entity_type,
          row.entity_id,
        );
        return {
          ...this.toFlagDto(row),
          previewSnippet: preview.snippet || '(Content unavailable)',
          entityTitle: preview.title,
          targetPostId: preview.postId,
          reporterDisplayName: reporterNames.get(row.reporter_id) ?? 'University Member',
        };
      }),
    );

    return {
      flags: {
        data: enrichedFlags,
        meta: {
          page: safePage,
          limit: safeLimit,
          total: Number(countRes.rows[0]?.total ?? 0),
        },
      },
      pendingPosts,
    };
  }

  async resolveFlag(
    flagId: string,
    dto: ResolveFlagDto,
    actor: AuthenticatedUser,
    ipAddress: string | null,
  ): Promise<FlagResponseDto> {
    const existingRes = await this.database.getPool().query<RawFlagRow>(
      `
      SELECT id, reporter_id, entity_type, entity_id, reason, details, status, resolved_by, resolution_note, created_at, resolved_at
      FROM content_flags
      WHERE id = $1
      `,
      [flagId],
    );

    const existing = existingRes.rows[0];
    if (!existing) {
      throw new NotFoundException('Content flag not found');
    }

    if (existing.status !== 'OPEN') {
      throw new ConflictException(`Flag is already resolved with status ${existing.status}`);
    }

    const updateRes = await this.database.getPool().query<RawFlagRow>(
      `
      UPDATE content_flags
      SET status = $1::flag_status,
          resolved_by = $2,
          resolution_note = $3,
          resolved_at = NOW()
      WHERE id = $4
      RETURNING id, reporter_id, entity_type, entity_id, reason, details, status, resolved_by, resolution_note, created_at, resolved_at
      `,
      [dto.status, actor.userId, dto.resolutionNote, flagId],
    );

    if (dto.status === 'RESOLVED_HIDDEN') {
      if (existing.entity_type === 'POST') {
        await this.discussionService.archivePostByModerator(existing.entity_id);
      } else {
        await this.discussionService.hideCommentByModerator(existing.entity_id);
      }
    }

    const action =
      dto.status === 'RESOLVED_HIDDEN' ? 'FLAG_RESOLVED_HIDDEN' : 'FLAG_RESOLVED_APPROVED';

    await this.moderationService.logAuditEvent({
      actorId: actor.userId,
      actorRole: actor.role,
      action,
      entityType: existing.entity_type,
      entityId: existing.entity_id,
      metadata: {
        flagId,
        reason: existing.reason,
        resolutionStatus: dto.status,
        resolutionNote: dto.resolutionNote,
      },
      ipAddress,
    });

    return this.toFlagDto(updateRes.rows[0]!);
  }

  async listAuditLogs(query: AuditLogQueryDto): Promise<PaginatedResponse<AuditLogItemDto>> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    const push = (val: unknown) => {
      params.push(val);
      return `$${params.length}`;
    };

    if (query.action) {
      conditions.push(`action = ${push(query.action)}`);
    }
    if (query.entityType) {
      conditions.push(`entity_type = ${push(query.entityType)}`);
    }
    if (query.actorRole) {
      conditions.push(`actor_role = ${push(query.actorRole)}::user_role`);
    }
    if (query.from) {
      conditions.push(`created_at >= ${push(new Date(query.from))}`);
    }
    if (query.to) {
      conditions.push(`created_at <= ${push(new Date(query.to))}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const countRes = await this.database
      .getPool()
      .query<{ total: string }>(`SELECT COUNT(*)::text AS total FROM audit_logs ${whereClause}`, params);
    const total = Number(countRes.rows[0]?.total ?? 0);

    const offset = (query.page - 1) * query.limit;
    const limitParam = push(query.limit);
    const offsetParam = push(offset);

    const rowsRes = await this.database.getPool().query<{
      id: string;
      actor_id: string;
      actor_role: UserRole;
      action: string;
      entity_type: string;
      entity_id: string;
      metadata: Record<string, unknown>;
      ip_address: string | null;
      created_at: Date;
    }>(
      `
      SELECT id, actor_id, actor_role, action, entity_type, entity_id, metadata, ip_address::text, created_at
      FROM audit_logs
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT ${limitParam} OFFSET ${offsetParam}
      `,
      params,
    );

    const actorNames = await this.usersService.getDisplayNamesByIds(
      rowsRes.rows.map((r) => r.actor_id),
    );

    return {
      data: rowsRes.rows.map((row) => ({
        id: row.id,
        actorId: row.actor_id,
        actorDisplayName: actorNames.get(row.actor_id) ?? 'System User',
        actorRole: row.actor_role,
        action: row.action,
        entityType: row.entity_type,
        entityId: row.entity_id,
        metadata: row.metadata ?? {},
        ipAddress: row.ip_address,
        createdAt: new Date(row.created_at).toISOString(),
      })),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
      },
    };
  }
}
