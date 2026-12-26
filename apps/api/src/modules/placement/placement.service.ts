import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  CreateDriveDto,
  DriveApplicationResponseDto,
  DriveDetailDto,
  DriveListItemDto,
  DriveStatus,
} from '@gradagora/contracts';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../common/infra/database.service';
import { JsonLoggerService } from '../../common/logger/json-logger.service';
import { DiscussionService } from '../discussion/discussion.service';
import { sanitizeMarkdown } from '../discussion/utils/markdown-sanitizer.util';
import { UsersService } from '../identity/users/users.service';
import { MediaService } from '../media/media.service';
import { ModerationService } from '../moderation/moderation.service';
import { EligibilityEngineService } from './eligibility-engine.service';
import {
  DRIVE_PUBLISHED_EVENT,
  type DrivePublishedEvent,
} from './events/drive-published.event';
import { assertDriveTransitionAllowed } from './utils/drive-state-machine.util';

interface RawDriveRow {
  id: string;
  company_id: string;
  role_title: string;
  compensation_text: string;
  description_md: string;
  jd_object_key: string | null;
  application_deadline: Date;
  status: DriveStatus;
  min_cgpa: string;
  max_active_backlogs: number;
  allowed_branches: string[];
  target_batches: number[];
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class PlacementService {
  constructor(
    private readonly database: DatabaseService,
    private readonly usersService: UsersService,
    private readonly discussionService: DiscussionService,
    private readonly moderationService: ModerationService,
    private readonly mediaService: MediaService,
    private readonly eligibilityEngine: EligibilityEngineService,
    private readonly eventEmitter: EventEmitter2,
    private readonly logger: JsonLoggerService,
  ) {}

  private toRules(row: RawDriveRow) {
    return {
      minCgpa: Number(row.min_cgpa),
      maxActiveBacklogs: Number(row.max_active_backlogs),
      allowedBranches: row.allowed_branches ?? [],
      targetBatches: (row.target_batches ?? []).map((b) => Number(b)),
    };
  }

  async createDrive(
    dto: CreateDriveDto,
    actor: AuthenticatedUser,
    ipAddress: string | null,
  ): Promise<DriveDetailDto> {
    const company = await this.discussionService.getCompanyById(dto.companyId);
    if (!company) {
      throw new NotFoundException('Selected company not found');
    }

    const sanitizedDesc = sanitizeMarkdown(dto.descriptionMd);
    const normalizedBranches = [...new Set(dto.allowedBranches.map((b) => b.trim().toUpperCase()))];
    const uniqueBatches = [...new Set(dto.targetBatches)];

    const insertRes = await this.database.getPool().query<{ id: string }>(
      `
      INSERT INTO crc_drives (
        company_id, created_by, role_title, compensation_text, description_md,
        jd_object_key, application_deadline, status, min_cgpa, max_active_backlogs,
        allowed_branches, target_batches
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'DRAFT'::drive_status, $8, $9, $10::text[], $11::smallint[])
      RETURNING id
      `,
      [
        dto.companyId,
        actor.userId,
        dto.roleTitle,
        dto.compensationText,
        sanitizedDesc,
        dto.jdObjectKey ?? null,
        new Date(dto.applicationDeadline),
        dto.minCgpa,
        dto.maxActiveBacklogs,
        normalizedBranches,
        uniqueBatches,
      ],
    );

    const driveId = insertRes.rows[0]!.id;

    await this.moderationService.logAuditEvent({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'DRIVE_CREATED',
      entityType: 'CRC_DRIVE',
      entityId: driveId,
      metadata: {
        companyId: dto.companyId,
        status: 'DRAFT',
      },
      ipAddress,
    });

    return this.getDriveById(driveId, actor);
  }

  async updateDriveStatus(
    driveId: string,
    nextStatus: DriveStatus,
    actor: AuthenticatedUser,
    ipAddress: string | null,
  ): Promise<DriveDetailDto> {
    const existingRes = await this.database.getPool().query<RawDriveRow>(
      `SELECT * FROM crc_drives WHERE id = $1`,
      [driveId],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new NotFoundException('Placement drive not found');
    }

    assertDriveTransitionAllowed(existing.status, nextStatus);

    if (existing.status !== nextStatus) {
      await this.database.getPool().query(
        `UPDATE crc_drives SET status = $1::drive_status, updated_at = NOW() WHERE id = $2`,
        [nextStatus, driveId],
      );

      await this.moderationService.logAuditEvent({
        actorId: actor.userId,
        actorRole: actor.role,
        action: 'DRIVE_STATUS_UPDATED',
        entityType: 'CRC_DRIVE',
        entityId: driveId,
        metadata: { from: existing.status, to: nextStatus },
        ipAddress,
      });

      if (existing.status === 'DRAFT' && nextStatus === 'OPEN') {
        const company = await this.discussionService.getCompanyById(existing.company_id);
        const event: DrivePublishedEvent = {
          driveId: existing.id,
          companyId: existing.company_id,
          companyName: company?.name ?? 'Partner Company',
          roleTitle: existing.role_title,
          rules: this.toRules(existing),
        };
        try {
          await this.eventEmitter.emitAsync(DRIVE_PUBLISHED_EVENT, event);
        } catch (err) {
          // NFR-REL-03: graceful degradation if notification dispatch fails.
          this.logger.warn(
            `DrivePublished event handler failed: ${err instanceof Error ? err.message : 'unknown'}`,
            PlacementService.name,
          );
        }
      }
    }

    return this.getDriveById(driveId, actor);
  }

  async listDrives(viewer: AuthenticatedUser): Promise<DriveListItemDto[]> {
    const isAdminOrCrc = viewer.role === 'CRC' || viewer.role === 'SUPER_ADMIN';
    const query = isAdminOrCrc
      ? `SELECT * FROM crc_drives ORDER BY created_at DESC`
      : `SELECT * FROM crc_drives WHERE status = 'OPEN'::drive_status ORDER BY application_deadline ASC`;

    const res = await this.database.getPool().query<RawDriveRow>(query);
    if (res.rows.length === 0) {
      return [];
    }

    const driveIds = res.rows.map((r) => r.id);
    const companyMap = await this.discussionService.getCompanySummariesByIds(
      res.rows.map((r) => r.company_id),
    );

    const studentProfile =
      viewer.role === 'STUDENT'
        ? await this.usersService.getStudentAcademicProfile(viewer.userId)
        : null;

    const appliedRes = await this.database.getPool().query<{ drive_id: string }>(
      `SELECT drive_id FROM drive_applications WHERE student_id = $1 AND drive_id = ANY($2::uuid[])`,
      [viewer.userId, driveIds],
    );
    const appliedSet = new Set(appliedRes.rows.map((r) => r.drive_id));

    const countMap = new Map<string, number>();
    if (isAdminOrCrc) {
      const countsRes = await this.database.getPool().query<{ drive_id: string; count: string }>(
        `SELECT drive_id, COUNT(*)::text AS count FROM drive_applications WHERE drive_id = ANY($1::uuid[]) GROUP BY drive_id`,
        [driveIds],
      );
      for (const row of countsRes.rows) {
        countMap.set(row.drive_id, Number(row.count));
      }
    }

    return res.rows.map((row) => {
      const rules = this.toRules(row);
      const company = companyMap.get(row.company_id) ?? {
        id: row.company_id,
        name: 'Company',
        slug: 'company',
      };

      return {
        id: row.id,
        company,
        roleTitle: row.role_title,
        compensationText: row.compensation_text,
        descriptionMd: row.description_md,
        jdObjectKey: row.jd_object_key,
        applicationDeadline: new Date(row.application_deadline).toISOString(),
        status: row.status,
        minCgpa: rules.minCgpa,
        maxActiveBacklogs: rules.maxActiveBacklogs,
        allowedBranches: rules.allowedBranches,
        targetBatches: rules.targetBatches,
        eligibility:
          viewer.role === 'STUDENT'
            ? this.eligibilityEngine.evaluate(rules, studentProfile)
            : null,
        hasApplied: appliedSet.has(row.id),
        ...(isAdminOrCrc ? { applicationCount: countMap.get(row.id) ?? 0 } : {}),
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString(),
      };
    });
  }

  async getDriveById(driveId: string, viewer: AuthenticatedUser): Promise<DriveDetailDto> {
    const res = await this.database.getPool().query<RawDriveRow>(
      `SELECT * FROM crc_drives WHERE id = $1`,
      [driveId],
    );
    const row = res.rows[0];
    if (!row) {
      throw new NotFoundException('Placement drive not found');
    }

    const isAdminOrCrc = viewer.role === 'CRC' || viewer.role === 'SUPER_ADMIN';
    const rules = this.toRules(row);

    const [linkedPrep, studentProfile, appliedRes, jdDownloadUrl] = await Promise.all([
      this.discussionService.getCompanyPrepSummary(row.company_id, viewer),
      viewer.role === 'STUDENT'
        ? this.usersService.getStudentAcademicProfile(viewer.userId)
        : Promise.resolve(null),
      this.database.getPool().query<{ id: string }>(
        `SELECT id FROM drive_applications WHERE drive_id = $1 AND student_id = $2`,
        [driveId, viewer.userId],
      ),
      row.jd_object_key
        ? this.mediaService.createPresignedDownloadUrl(row.jd_object_key)
        : Promise.resolve(null),
    ]);

    let applicationCount: number | undefined;
    if (isAdminOrCrc) {
      const countRes = await this.database.getPool().query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM drive_applications WHERE drive_id = $1`,
        [driveId],
      );
      applicationCount = Number(countRes.rows[0]?.count ?? 0);
    }

    return {
      id: row.id,
      company: linkedPrep.company,
      roleTitle: row.role_title,
      compensationText: row.compensation_text,
      descriptionMd: row.description_md,
      jdObjectKey: row.jd_object_key,
      jdDownloadUrl,
      applicationDeadline: new Date(row.application_deadline).toISOString(),
      status: row.status,
      minCgpa: rules.minCgpa,
      maxActiveBacklogs: rules.maxActiveBacklogs,
      allowedBranches: rules.allowedBranches,
      targetBatches: rules.targetBatches,
      eligibility:
        viewer.role === 'STUDENT'
          ? this.eligibilityEngine.evaluate(rules, studentProfile)
          : null,
      hasApplied: (appliedRes.rowCount ?? 0) > 0,
      ...(applicationCount !== undefined ? { applicationCount } : {}),
      linkedPrep,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  async applyToDrive(
    driveId: string,
    actor: AuthenticatedUser,
  ): Promise<DriveApplicationResponseDto> {
    if (actor.role !== 'STUDENT') {
      throw new ForbiddenException('Only STUDENT accounts can apply to CRC placement drives');
    }

    const res = await this.database.getPool().query<RawDriveRow>(
      `SELECT * FROM crc_drives WHERE id = $1`,
      [driveId],
    );
    const row = res.rows[0];
    if (!row) {
      throw new NotFoundException('Placement drive not found');
    }

    if (row.status !== 'OPEN') {
      throw new ForbiddenException(`Drive is not open for applications (status: ${row.status})`);
    }

    if (new Date(row.application_deadline).getTime() <= Date.now()) {
      throw new ForbiddenException('Application deadline for this drive has passed');
    }

    const profile = await this.usersService.getStudentAcademicProfile(actor.userId);
    const eligibility = this.eligibilityEngine.evaluate(this.toRules(row), profile);
    if (!eligibility.isEligible) {
      throw new ForbiddenException(eligibility.reasons.join('; '));
    }

    const insertRes = await this.database.getPool().query<{
      id: string;
      drive_id: string;
      student_id: string;
      applied_at: Date;
    }>(
      `
      INSERT INTO drive_applications (drive_id, student_id)
      VALUES ($1, $2)
      ON CONFLICT (drive_id, student_id) DO NOTHING
      RETURNING id, drive_id, student_id, applied_at
      `,
      [driveId, actor.userId],
    );

    const inserted = insertRes.rows[0];
    if (inserted) {
      return {
        id: inserted.id,
        driveId: inserted.drive_id,
        studentId: inserted.student_id,
        appliedAt: new Date(inserted.applied_at).toISOString(),
        alreadyApplied: false,
      };
    }

    const existingApp = await this.database.getPool().query<{
      id: string;
      drive_id: string;
      student_id: string;
      applied_at: Date;
    }>(
      `SELECT id, drive_id, student_id, applied_at FROM drive_applications WHERE drive_id = $1 AND student_id = $2`,
      [driveId, actor.userId],
    );
    const appRow = existingApp.rows[0]!;
    return {
      id: appRow.id,
      driveId: appRow.drive_id,
      studentId: appRow.student_id,
      appliedAt: new Date(appRow.applied_at).toISOString(),
      alreadyApplied: true,
    };
  }
}
