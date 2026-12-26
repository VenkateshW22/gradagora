import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DatabaseService } from '../../common/infra/database.service';
import { JsonLoggerService } from '../../common/logger/json-logger.service';
import { DiscussionService } from '../discussion/discussion.service';
import { PostgresSearchService } from '../discussion/search/search.service';
import { UsersService } from '../identity/users/users.service';
import { MediaService } from '../media/media.service';
import { ModerationService } from '../moderation/moderation.service';
import { DriveNotificationQueue } from '../notification/drive-notification.queue';
import { ConsoleEmailProvider } from '../notification/email/email-provider';
import { NotificationService } from '../notification/notification.service';
import { EligibilityEngineService } from './eligibility-engine.service';
import { DRIVE_PUBLISHED_EVENT, type DrivePublishedEvent } from './events/drive-published.event';
import { PlacementService } from './placement.service';

describe('PlacementModule & NotificationModule BullMQ (PG + Redis integration)', () => {
  const config = new ConfigService({
    DATABASE_URL:
      process.env.DATABASE_URL ??
      'postgresql://gradagora:gradagora_dev_password@localhost:5432/gradagora',
    REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379',
    S3_ENDPOINT: process.env.S3_ENDPOINT ?? 'http://localhost:9000',
    S3_BUCKET: process.env.S3_BUCKET ?? 'gradagora-media',
    S3_ACCESS_KEY: process.env.S3_ACCESS_KEY ?? 'minioadmin',
    S3_SECRET_KEY: process.env.S3_SECRET_KEY ?? 'minioadmin_dev_password',
  });

  const database = new DatabaseService(config);
  const logger = new JsonLoggerService();
  const usersService = new UsersService(database);
  const moderationService = new ModerationService(database);
  const mediaService = new MediaService(config);
  const searchService = new PostgresSearchService(database);
  const discussionService = new DiscussionService(
    database,
    usersService,
    moderationService,
    mediaService,
    searchService,
  );
  const eligibilityEngine = new EligibilityEngineService();
  const eventEmitter = new EventEmitter2();
  const placementService = new PlacementService(
    database,
    usersService,
    discussionService,
    moderationService,
    mediaService,
    eligibilityEngine,
    eventEmitter,
    logger,
  );
  const emailProvider = new ConsoleEmailProvider(logger);
  const notificationService = new NotificationService(database, usersService, emailProvider);
  const notificationQueue = new DriveNotificationQueue(config, notificationService, logger);

  const suffix = Date.now();
  let crcId: string;
  let companyId: string;
  let eligibleStudentId: string;
  let ineligibleStudentId: string;
  let createdDriveId: string;

  beforeAll(async () => {
    notificationQueue.onModuleInit();
    eventEmitter.on(DRIVE_PUBLISHED_EVENT, (event: DrivePublishedEvent) =>
      notificationQueue.handleDrivePublished(event),
    );

    const crcRes = await database.getPool().query<{ id: string }>(
      `SELECT id FROM users WHERE role = 'CRC' LIMIT 1`,
    );
    const compRes = await database.getPool().query<{ id: string }>(
      `SELECT id FROM companies LIMIT 1`,
    );
    crcId = crcRes.rows[0]!.id;
    companyId = compRes.rows[0]!.id;

    // Create 1 eligible student (CSE, batch 2097, CGPA 8.9, 0 backlogs)
    const eRes = await database.getPool().query<{ id: string }>(
      `
      INSERT INTO users (email, full_name, role, sso_provider, sso_subject_id)
      VALUES ($1, 'Eligible Student', 'STUDENT'::user_role, 'test', $2)
      RETURNING id
      `,
      [`eligible.${suffix}@university.edu.local`, `elig-sub-${suffix}`],
    );
    eligibleStudentId = eRes.rows[0]!.id;
    await database.getPool().query(
      `INSERT INTO student_profiles (user_id, roll_number, branch, batch_year, current_cgpa, active_backlogs) VALUES ($1, $2, 'CSE', 2097, 8.90, 0)`,
      [eligibleStudentId, `ELIG-${suffix}`],
    );

    // Create 1 ineligible student (CSE, batch 2097, CGPA 6.2, 1 backlog)
    const iRes = await database.getPool().query<{ id: string }>(
      `
      INSERT INTO users (email, full_name, role, sso_provider, sso_subject_id)
      VALUES ($1, 'Ineligible Student', 'STUDENT'::user_role, 'test', $2)
      RETURNING id
      `,
      [`ineligible.${suffix}@university.edu.local`, `inelig-sub-${suffix}`],
    );
    ineligibleStudentId = iRes.rows[0]!.id;
    await database.getPool().query(
      `INSERT INTO student_profiles (user_id, roll_number, branch, batch_year, current_cgpa, active_backlogs) VALUES ($1, $2, 'CSE', 2097, 6.20, 1)`,
      [ineligibleStudentId, `INELIG-${suffix}`],
    );
  });

  afterAll(async () => {
    await notificationQueue.onModuleDestroy();
    if (createdDriveId) {
      await database.getPool().query('DELETE FROM audit_logs WHERE entity_id = $1', [
        createdDriveId,
      ]);
      await database.getPool().query('DELETE FROM crc_drives WHERE id = $1', [createdDriveId]);
    }
    await database.getPool().query('DELETE FROM users WHERE id = ANY($1::uuid[])', [
      [eligibleStudentId, ineligibleStudentId],
    ]);
    await database.onModuleDestroy();
  });

  it('publishes drive DRAFT->OPEN, dispatches BullMQ notifications only to eligible student, enforces apply eligibility, and links prep', async () => {
    const drive = await placementService.createDrive(
      {
        companyId,
        roleTitle: 'Cloud Platform SDE',
        compensationText: '20 LPA CTC',
        descriptionMd: 'Build reliable distributed cloud systems.',
        applicationDeadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        minCgpa: 7.5,
        maxActiveBacklogs: 0,
        allowedBranches: ['CSE'],
        targetBatches: [2097],
      },
      { userId: crcId, role: 'CRC' },
      '127.0.0.1',
    );
    createdDriveId = drive.id;
    expect(drive.status).toBe('DRAFT');

    const opened = await placementService.updateDriveStatus(
      createdDriveId,
      'OPEN',
      { userId: crcId, role: 'CRC' },
      '127.0.0.1',
    );
    expect(opened.status).toBe('OPEN');
    expect(opened.linkedPrep.company.id).toBe(companyId);

    // Poll PostgreSQL until BullMQ worker completes notification insertion (max 10s).
    let eligibleCount = 0;
    for (let attempt = 0; attempt < 20; attempt++) {
      const nRes = await database.getPool().query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM notifications WHERE user_id = $1 AND action_url = $2`,
        [eligibleStudentId, `/drives/${createdDriveId}`],
      );
      eligibleCount = Number(nRes.rows[0]?.count ?? 0);
      if (eligibleCount > 0) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    expect(eligibleCount).toBe(1);

    const ineligibleNotif = await database.getPool().query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM notifications WHERE user_id = $1 AND action_url = $2`,
      [ineligibleStudentId, `/drives/${createdDriveId}`],
    );
    expect(Number(ineligibleNotif.rows[0]?.count ?? 0)).toBe(0);

    // Eligible student can apply idempotently
    const firstApply = await placementService.applyToDrive(createdDriveId, {
      userId: eligibleStudentId,
      role: 'STUDENT',
    });
    expect(firstApply.alreadyApplied).toBe(false);
    const secondApply = await placementService.applyToDrive(createdDriveId, {
      userId: eligibleStudentId,
      role: 'STUDENT',
    });
    expect(secondApply.alreadyApplied).toBe(true);

    // Ineligible student is rejected with 403 citing exact unmet criteria
    await expect(
      placementService.applyToDrive(createdDriveId, {
        userId: ineligibleStudentId,
        role: 'STUDENT',
      }),
    ).rejects.toThrow(ForbiddenException);

    // Audit trail contains DRIVE_CREATED and DRIVE_STATUS_UPDATED
    const auditRes = await database.getPool().query<{ action: string }>(
      `SELECT action FROM audit_logs WHERE entity_id = $1 ORDER BY created_at ASC`,
      [createdDriveId],
    );
    expect(auditRes.rows.map((r) => r.action)).toEqual(['DRIVE_CREATED', 'DRIVE_STATUS_UPDATED']);
  });
});
