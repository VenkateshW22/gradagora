import { ConflictException, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../../common/infra/database.service';
import { DiscussionService } from '../discussion/discussion.service';
import { UsersService } from '../identity/users/users.service';
import { ModerationQueueService } from './moderation-queue.service';
import { ModerationService } from './moderation.service';

describe('ModerationQueueService', () => {
  const actor = { userId: '11111111-1111-4111-8111-111111111111', role: 'FACULTY' as const };

  function buildMocks() {
    const client = {
      query: jest.fn(),
      release: jest.fn(),
    };
    const pool = {
      query: jest.fn(),
      connect: jest.fn().mockResolvedValue(client),
    };
    const database = { getPool: () => pool } as unknown as DatabaseService;
    const moderationService = { logAuditEvent: jest.fn().mockResolvedValue(undefined) } as unknown as ModerationService;
    const discussionService = {
      getEntityPreview: jest.fn().mockResolvedValue({
        exists: true,
        postId: '22222222-2222-4222-8222-222222222222',
        title: 'Test Post',
        snippet: 'Snippet',
      }),
      listPendingReviewPosts: jest.fn().mockResolvedValue([]),
      archivePostByModerator: jest.fn().mockResolvedValue(undefined),
      hideCommentByModerator: jest.fn().mockResolvedValue(undefined),
    } as unknown as DiscussionService;
    const usersService = {
      getDisplayNamesByIds: jest.fn().mockResolvedValue(new Map()),
    } as unknown as UsersService;

    const service = new ModerationQueueService(
      database,
      moderationService,
      discussionService,
      usersService,
    );

    return { service, pool, client, moderationService, discussionService };
  }

  it('throws 404 when flagging a nonexistent entity', async () => {
    const { service, discussionService } = buildMocks();
    (discussionService.getEntityPreview as jest.Mock).mockResolvedValueOnce({ exists: false });

    await expect(
      service.createFlag(
        {
          entityType: 'POST',
          entityId: '22222222-2222-4222-8222-222222222222',
          reason: 'SPAM',
        },
        actor,
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('throws 409 Conflict on duplicate OPEN flag by the same reporter', async () => {
    const { service, client } = buildMocks();
    client.query
      .mockResolvedValueOnce({}) // BEGIN
      .mockResolvedValueOnce({ rows: [{ id: 'existing-flag' }] }) // dup check
      .mockResolvedValueOnce({}) // ROLLBACK
      .mockResolvedValueOnce({}); // catch ROLLBACK

    await expect(
      service.createFlag(
        {
          entityType: 'POST',
          entityId: '22222222-2222-4222-8222-222222222222',
          reason: 'SPAM',
        },
        actor,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('throws 409 Conflict when resolving an already-resolved flag', async () => {
    const { service, pool } = buildMocks();
    pool.query.mockResolvedValueOnce({
      rows: [
        {
          id: '33333333-3333-4333-8333-333333333333',
          reporter_id: actor.userId,
          entity_type: 'POST',
          entity_id: '22222222-2222-4222-8222-222222222222',
          reason: 'SPAM',
          details: null,
          status: 'RESOLVED_APPROVED',
          resolved_by: actor.userId,
          resolution_note: 'Already checked',
          created_at: new Date(),
          resolved_at: new Date(),
        },
      ],
    });

    await expect(
      service.resolveFlag(
        '33333333-3333-4333-8333-333333333333',
        { status: 'RESOLVED_HIDDEN', resolutionNote: 'Re-closing' },
        actor,
        '127.0.0.1',
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('delegates RESOLVED_HIDDEN to DiscussionService and records audit log', async () => {
    const { service, pool, discussionService, moderationService } = buildMocks();
    const flagRow = {
      id: '33333333-3333-4333-8333-333333333333',
      reporter_id: actor.userId,
      entity_type: 'COMMENT',
      entity_id: '44444444-4444-4444-8444-444444444444',
      reason: 'ABUSIVE',
      details: 'Offensive text',
      status: 'OPEN',
      resolved_by: null,
      resolution_note: null,
      created_at: new Date(),
      resolved_at: null,
    };

    pool.query
      .mockResolvedValueOnce({ rows: [flagRow] })
      .mockResolvedValueOnce({
        rows: [
          {
            ...flagRow,
            status: 'RESOLVED_HIDDEN',
            resolved_by: actor.userId,
            resolution_note: 'Violates code of conduct',
            resolved_at: new Date(),
          },
        ],
      });

    await service.resolveFlag(
      flagRow.id,
      { status: 'RESOLVED_HIDDEN', resolutionNote: 'Violates code of conduct' },
      actor,
      '127.0.0.1',
    );

    expect(discussionService.hideCommentByModerator).toHaveBeenCalledWith(flagRow.entity_id);
    expect(moderationService.logAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'FLAG_RESOLVED_HIDDEN',
        entityType: 'COMMENT',
        entityId: flagRow.entity_id,
      }),
    );
  });
});
