import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../../common/infra/database.service';
import { UsersService } from '../identity/users/users.service';
import { MediaService } from '../media/media.service';
import { ModerationService } from '../moderation/moderation.service';
import { DiscussionService } from './discussion.service';
import { PostgresSearchService } from './search/search.service';

describe('DiscussionService (PostgreSQL integration)', () => {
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
  const service = new DiscussionService(
    database,
    usersService,
    moderationService,
    mediaService,
    searchService,
  );

  let studentId: string;
  let facultyId: string;
  let companyId: string;
  let createdPostId: string;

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
    if (createdPostId) {
      await database.getPool().query('DELETE FROM audit_logs WHERE entity_id = $1', [
        createdPostId,
      ]);
      await database.getPool().query('DELETE FROM interview_posts WHERE id = $1', [createdPostId]);
    }
    await database.onModuleDestroy();
  });

  it('supports post creation, faceted FTS search, atomic voting, bookmarking, anonymity masking, comments, and verification audit', async () => {
    const created = await service.createPost(
      {
        companyId,
        roleTitle: 'Quantum Distributed Kernel Engineer',
        driveType: 'ON_CAMPUS',
        batchYear: 2027,
        verdict: 'SELECTED',
        difficulty: 4,
        isAnonymous: true,
        summary: 'Deep dive on Dijkstra shortest paths and consensus protocols.',
        tagIds: [],
        rounds: [
          {
            roundNumber: 1,
            type: 'TECHNICAL',
            durationMinutes: 60,
            contentMarkdown: 'Asked to prove correctness of Dijkstra with $O((V+E)\\log V)$.',
            mediaObjectKeys: [],
          },
        ],
      },
      { userId: studentId, role: 'STUDENT' },
    );
    createdPostId = created.id;

    // Accountable anonymity: masked for STUDENT, unmasked for FACULTY
    expect(created.author).toEqual({ displayName: 'Anonymous Student', isAnonymous: true });
    expect('authorId' in created.author).toBe(false);

    const facultyView = await service.getPostById(createdPostId, {
      userId: facultyId,
      role: 'FACULTY',
    });
    expect(facultyView.author).toMatchObject({ authorId: studentId, isAnonymous: true });

    // Faceted FTS search
    const searchRes = await service.searchPosts(
      { q: 'Dijkstra consensus', verdict: 'SELECTED', page: 1, limit: 10 },
      { userId: studentId, role: 'STUDENT' },
    );
    expect(searchRes.data.some((p) => p.id === createdPostId)).toBe(true);

    // Atomic vote toggle (+1 then -1)
    const voteOn = await service.toggleVote(createdPostId, {
      userId: studentId,
      role: 'STUDENT',
    });
    expect(voteOn.hasVoted).toBe(true);
    expect(voteOn.upvoteCount).toBe(1);

    const voteOff = await service.toggleVote(createdPostId, {
      userId: studentId,
      role: 'STUDENT',
    });
    expect(voteOff.hasVoted).toBe(false);
    expect(voteOff.upvoteCount).toBe(0);

    // Bookmark toggle
    const bm = await service.toggleBookmark(createdPostId, {
      userId: studentId,
      role: 'STUDENT',
    });
    expect(bm.hasBookmarked).toBe(true);

    // Nested comments
    const parentComment = await service.createComment(
      createdPostId,
      { body: 'Great writeup!', isAnonymous: true },
      { userId: studentId, role: 'STUDENT' },
    );
    await service.createComment(
      createdPostId,
      { body: 'Thanks!', parentId: parentComment.id, isAnonymous: false },
      { userId: facultyId, role: 'FACULTY' },
    );
    const tree = await service.listComments(createdPostId, {
      userId: studentId,
      role: 'STUDENT',
    });
    expect(tree).toHaveLength(1);
    expect(tree[0]?.replies).toHaveLength(1);

    // Faculty verification + audit log
    const verified = await service.verifyPost(
      createdPostId,
      { userId: facultyId, role: 'FACULTY' },
      '127.0.0.1',
    );
    expect(verified.verifiedBy?.id).toBe(facultyId);

    const auditRes = await database.getPool().query<{ action: string }>(
      `SELECT action FROM audit_logs WHERE entity_id = $1 AND action = 'POST_VERIFIED'`,
      [createdPostId],
    );
    expect(auditRes.rows).toHaveLength(1);
  });
});
