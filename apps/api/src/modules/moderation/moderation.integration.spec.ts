import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../../common/infra/database.service';
import { DiscussionService } from '../discussion/discussion.service';
import { PostgresSearchService } from '../discussion/search/search.service';
import { UsersService } from '../identity/users/users.service';
import { MediaService } from '../media/media.service';
import { ModerationQueueService } from './moderation-queue.service';
import { ModerationService } from './moderation.service';

describe('ModerationQueueService (PostgreSQL integration)', () => {
  const config = new ConfigService({
    DATABASE_URL:
      process.env.DATABASE_URL ??
      'postgresql://gradagora:gradagora_dev_password@localhost:5432/gradagora',
    S3_ENDPOINT: process.env.S3_ENDPOINT ?? 'http://localhost:9000',
    S3_BUCKET: process.env.S3_BUCKET ?? 'gradagora-media',
    S3_ACCESS_KEY: process.env.S3_ACCESS_KEY ?? 'minioadmin',
    S3_SECRET_KEY: process.env.S3_SECRET_KEY ?? 'minioadmin_dev_password',
  });
  const database = new DatabaseService(config);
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
  const queueService = new ModerationQueueService(
    database,
    moderationService,
    discussionService,
    usersService,
  );

  let studentId: string;
  let facultyId: string;
  let companyId: string;
  let postId: string;
  let flagId: string;

  beforeAll(async () => {
    const stuRes = await database.getPool().query<{ id: string }>(
      `SELECT id FROM users WHERE role = 'STUDENT' LIMIT 1`,
    );
    const facRes = await database.getPool().query<{ id: string }>(
      `SELECT id FROM users WHERE role = 'FACULTY' LIMIT 1`,
    );
    const compRes = await database.getPool().query<{ id: string }>(
      `SELECT id FROM companies LIMIT 1`,
    );
    studentId = stuRes.rows[0]!.id;
    facultyId = facRes.rows[0]!.id;
    companyId = compRes.rows[0]!.id;
  });

  afterAll(async () => {
    if (flagId) {
      await database.getPool().query('DELETE FROM content_flags WHERE id = $1', [flagId]);
    }
    if (postId) {
      await database.getPool().query('DELETE FROM audit_logs WHERE entity_id = $1', [postId]);
      await database.getPool().query('DELETE FROM interview_posts WHERE id = $1', [postId]);
    }
    await database.onModuleDestroy();
  });

  it('prevents duplicate flags, hides post on RESOLVED_HIDDEN, removes from search, and logs to audit_logs', async () => {
    const post = await discussionService.createPost(
      {
        companyId,
        roleTitle: 'ModerationTestUniqueRoleXYZ',
        driveType: 'ON_CAMPUS',
        batchYear: 2027,
        verdict: 'PENDING',
        difficulty: 3,
        isAnonymous: false,
        summary: 'Unique moderation integration test content for flagging.',
        tagIds: [],
        rounds: [
          {
            roundNumber: 1,
            type: 'HR',
            durationMinutes: 30,
            contentMarkdown: 'Standard HR questions.',
            mediaObjectKeys: [],
          },
        ],
      },
      { userId: studentId, role: 'STUDENT' },
    );
    postId = post.id;

    // Student flags post
    const flag = await queueService.createFlag(
      {
        entityType: 'POST',
        entityId: postId,
        reason: 'SPAM',
        details: 'Integration test flag',
      },
      { userId: studentId, role: 'STUDENT' },
    );
    flagId = flag.id;

    // Duplicate OPEN flag by same reporter -> 409 Conflict
    await expect(
      queueService.createFlag(
        {
          entityType: 'POST',
          entityId: postId,
          reason: 'SPAM',
        },
        { userId: studentId, role: 'STUDENT' },
      ),
    ).rejects.toThrow(ConflictException);

    // Faculty resolves as RESOLVED_HIDDEN
    const resolved = await queueService.resolveFlag(
      flagId,
      { status: 'RESOLVED_HIDDEN', resolutionNote: 'Confirmed spam in integration test' },
      { userId: facultyId, role: 'FACULTY' },
      '127.0.0.1',
    );
    expect(resolved.status).toBe('RESOLVED_HIDDEN');

    // Post is now excluded from public search
    const searchRes = await discussionService.searchPosts(
      { q: 'ModerationTestUniqueRoleXYZ', page: 1, limit: 10 },
      { userId: studentId, role: 'STUDENT' },
    );
    expect(searchRes.data.some((p) => p.id === postId)).toBe(false);

    // Audit log is recorded and queryable with resolved actorDisplayName
    const logs = await queueService.listAuditLogs({
      action: 'FLAG_RESOLVED_HIDDEN',
      page: 1,
      limit: 20,
    });
    const entry = logs.data.find((l) => l.entityId === postId);
    expect(entry).toBeDefined();
    expect(entry?.actorRole).toBe('FACULTY');
    expect(entry?.actorDisplayName.length).toBeGreaterThan(0);
  });
});
