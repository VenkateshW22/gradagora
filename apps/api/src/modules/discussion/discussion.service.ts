import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  BookmarkToggleResponseDto,
  CommentDto,
  CompanyDto,
  CompanyPrepSummaryDto,
  CreateCommentDto,
  CreatePostDto,
  PaginatedResponse,
  PendingReviewPostDto,
  PostQueryFilterDto,
  PostResponseDto,
  PostStatus,
  ResolvedRound,
  Round,
  TagDto,
  UpdatePostDto,
  VoteToggleResponseDto,
} from '@gradagora/contracts';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../common/infra/database.service';
import { UsersService } from '../identity/users/users.service';
import { MediaService } from '../media/media.service';
import { ModerationService } from '../moderation/moderation.service';
import { SEARCH_SERVICE, type SearchService } from './search/search.service';
import { serializeAuthor } from './utils/anonymity.serializer';
import { sanitizeMarkdown } from './utils/markdown-sanitizer.util';
import { assertPostTransitionAllowed } from './utils/post-state-machine.util';

interface RawPostRow {
  id: string;
  author_id: string;
  company_id: string;
  company_name: string;
  company_slug: string;
  role_title: string;
  drive_type: PostResponseDto['driveType'];
  batch_year: number;
  verdict: PostResponseDto['verdict'];
  difficulty: number;
  is_anonymous: boolean;
  status: PostStatus;
  summary: string;
  rounds: Round[];
  upvote_count: number;
  verified_by: string | null;
  verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class DiscussionService {
  constructor(
    private readonly database: DatabaseService,
    private readonly usersService: UsersService,
    private readonly moderationService: ModerationService,
    private readonly mediaService: MediaService,
    @Inject(SEARCH_SERVICE) private readonly searchService: SearchService,
  ) {}

  async listCompanies(): Promise<CompanyDto[]> {
    // Module boundary rule (HLD Section 2): do NOT join crc_drives directly.
    // activeDriveCount returns 0 until Sprint 3 PlacementModule exports its service interface.
    const res = await this.database.getPool().query<{
      id: string;
      name: string;
      slug: string;
      logo_url: string | null;
      industry: string | null;
      post_count: string;
    }>(
      `
      SELECT
        c.id,
        c.name,
        c.slug,
        c.logo_url,
        c.industry,
        COUNT(p.id) FILTER (WHERE p.status = 'PUBLISHED')::text AS post_count
      FROM companies c
      LEFT JOIN interview_posts p ON p.company_id = c.id
      GROUP BY c.id
      ORDER BY c.name ASC
      `,
    );

    return res.rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      logoUrl: row.logo_url,
      industry: row.industry,
      postCount: Number(row.post_count),
      activeDriveCount: 0,
    }));
  }

  async listTags(): Promise<TagDto[]> {
    const res = await this.database.getPool().query<TagDto>(
      `SELECT id, name, slug FROM tags ORDER BY name ASC`,
    );
    return res.rows;
  }

  private sanitizeRounds(rounds: Round[]): Round[] {
    return rounds.map((round) => ({
      ...round,
      contentMarkdown: sanitizeMarkdown(round.contentMarkdown),
      mediaObjectKeys: round.mediaObjectKeys ?? [],
    }));
  }

  private async hydratePosts(
    postIds: string[],
    viewer: AuthenticatedUser,
    includePresignedMedia: boolean,
  ): Promise<PostResponseDto[]> {
    if (postIds.length === 0) {
      return [];
    }

    const pool = this.database.getPool();
    const postsRes = await pool.query<RawPostRow>(
      `
      SELECT
        p.id,
        p.author_id,
        p.company_id,
        c.name AS company_name,
        c.slug AS company_slug,
        p.role_title,
        p.drive_type,
        p.batch_year,
        p.verdict,
        p.difficulty,
        p.is_anonymous,
        p.status,
        p.summary,
        p.rounds,
        p.upvote_count,
        p.verified_by,
        p.verified_at,
        p.created_at,
        p.updated_at
      FROM interview_posts p
      JOIN companies c ON c.id = p.company_id
      WHERE p.id = ANY($1::uuid[])
      `,
      [postIds],
    );

    const tagsRes = await pool.query<{ post_id: string; id: string; name: string; slug: string }>(
      `
      SELECT pt.post_id, t.id, t.name, t.slug
      FROM post_tags pt
      JOIN tags t ON t.id = pt.tag_id
      WHERE pt.post_id = ANY($1::uuid[])
      ORDER BY t.name ASC
      `,
      [postIds],
    );

    const votesRes = await pool.query<{ post_id: string }>(
      `SELECT post_id FROM votes WHERE user_id = $1 AND post_id = ANY($2::uuid[])`,
      [viewer.userId, postIds],
    );

    const bookmarksRes = await pool.query<{ post_id: string }>(
      `SELECT post_id FROM bookmarks WHERE user_id = $1 AND post_id = ANY($2::uuid[])`,
      [viewer.userId, postIds],
    );

    const userIdsToResolve: string[] = [];
    const mediaKeysToResolve: string[] = [];
    for (const row of postsRes.rows) {
      userIdsToResolve.push(row.author_id);
      if (row.verified_by) {
        userIdsToResolve.push(row.verified_by);
      }
      if (includePresignedMedia) {
        for (const round of row.rounds) {
          for (const key of round.mediaObjectKeys ?? []) {
            mediaKeysToResolve.push(key);
          }
        }
      }
    }

    const [displayNames, mediaUrlMap] = await Promise.all([
      this.usersService.getDisplayNamesByIds(userIdsToResolve),
      includePresignedMedia
        ? this.mediaService.resolveMediaUrls(mediaKeysToResolve)
        : Promise.resolve({} as Record<string, string>),
    ]);

    const tagsByPost = new Map<string, TagDto[]>();
    for (const row of tagsRes.rows) {
      const arr = tagsByPost.get(row.post_id) ?? [];
      arr.push({ id: row.id, name: row.name, slug: row.slug });
      tagsByPost.set(row.post_id, arr);
    }

    const votedSet = new Set(votesRes.rows.map((r) => r.post_id));
    const bookmarkedSet = new Set(bookmarksRes.rows.map((r) => r.post_id));
    const rowById = new Map(postsRes.rows.map((r) => [r.id, r]));

    const ordered: PostResponseDto[] = [];
    for (const id of postIds) {
      const row = rowById.get(id);
      if (!row) continue;

      const resolvedRounds: ResolvedRound[] = (row.rounds ?? []).map((round) => {
        const mediaUrls: Record<string, string> = {};
        if (includePresignedMedia) {
          for (const key of round.mediaObjectKeys ?? []) {
            const url = mediaUrlMap[key];
            if (url) {
              mediaUrls[key] = url;
            }
          }
        }
        return {
          ...round,
          mediaObjectKeys: round.mediaObjectKeys ?? [],
          mediaUrls,
        };
      });

      const authorName = displayNames.get(row.author_id) ?? 'University Member';
      const verifierName = row.verified_by
        ? (displayNames.get(row.verified_by) ?? 'Faculty Member')
        : null;

      ordered.push({
        id: row.id,
        company: {
          id: row.company_id,
          name: row.company_name,
          slug: row.company_slug,
        },
        roleTitle: row.role_title,
        driveType: row.drive_type,
        batchYear: Number(row.batch_year),
        verdict: row.verdict,
        difficulty: Number(row.difficulty),
        isAnonymous: row.is_anonymous,
        status: row.status,
        summary: row.summary,
        rounds: resolvedRounds,
        tags: tagsByPost.get(row.id) ?? [],
        author: serializeAuthor(row.author_id, authorName, row.is_anonymous, viewer.role),
        upvoteCount: Number(row.upvote_count),
        hasVoted: votedSet.has(row.id),
        hasBookmarked: bookmarkedSet.has(row.id),
        verifiedBy:
          row.verified_by && verifierName
            ? { id: row.verified_by, displayName: verifierName }
            : null,
        verifiedAt: row.verified_at ? new Date(row.verified_at).toISOString() : null,
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString(),
      });
    }

    return ordered;
  }

  async searchPosts(
    filter: PostQueryFilterDto,
    viewer: AuthenticatedUser,
  ): Promise<PaginatedResponse<PostResponseDto>> {
    const { postIds, total } = await this.searchService.searchPostIds(filter);
    const data = await this.hydratePosts(postIds, viewer, false);
    return {
      data,
      meta: {
        page: filter.page,
        limit: filter.limit,
        total,
      },
    };
  }

  async getPostById(postId: string, viewer: AuthenticatedUser): Promise<PostResponseDto> {
    const posts = await this.hydratePosts([postId], viewer, true);
    const post = posts[0];
    if (!post) {
      throw new NotFoundException('Interview post not found');
    }
    return post;
  }

  async createPost(dto: CreatePostDto, actor: AuthenticatedUser): Promise<PostResponseDto> {
    const companyRes = await this.database
      .getPool()
      .query<{ id: string }>('SELECT id FROM companies WHERE id = $1', [dto.companyId]);
    if (!companyRes.rows[0]) {
      throw new NotFoundException('Selected company not found');
    }

    const sanitizedSummary = sanitizeMarkdown(dto.summary);
    const sanitizedRounds = this.sanitizeRounds(dto.rounds);
    const status: PostStatus = dto.status ?? 'PUBLISHED';

    const client = await this.database.getPool().connect();
    let createdId: string;

    try {
      await client.query('BEGIN');
      const insertRes = await client.query<{ id: string }>(
        `
        INSERT INTO interview_posts (
          author_id, company_id, role_title, drive_type, batch_year,
          verdict, difficulty, is_anonymous, status, summary, rounds
        )
        VALUES (
          $1, $2, $3, $4::drive_type, $5,
          $6::interview_verdict, $7, $8, $9::post_status, $10, $11::jsonb
        )
        RETURNING id
        `,
        [
          actor.userId,
          dto.companyId,
          dto.roleTitle,
          dto.driveType,
          dto.batchYear,
          dto.verdict,
          dto.difficulty,
          dto.isAnonymous,
          status,
          sanitizedSummary,
          JSON.stringify(sanitizedRounds),
        ],
      );
      createdId = insertRes.rows[0]!.id;

      for (const tagId of new Set(dto.tagIds)) {
        await client.query(
          `INSERT INTO post_tags (post_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [createdId, tagId],
        );
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    return this.getPostById(createdId, actor);
  }

  async updatePost(
    postId: string,
    dto: UpdatePostDto,
    actor: AuthenticatedUser,
    ipAddress: string | null,
  ): Promise<PostResponseDto> {
    const existingRes = await this.database.getPool().query<{
      id: string;
      author_id: string;
      status: PostStatus;
    }>('SELECT id, author_id, status FROM interview_posts WHERE id = $1', [postId]);

    const existing = existingRes.rows[0];
    if (!existing) {
      throw new NotFoundException('Interview post not found');
    }

    const nextStatus = dto.status ?? existing.status;
    assertPostTransitionAllowed(
      existing.status,
      nextStatus,
      actor.userId,
      actor.role,
      existing.author_id,
    );

    const setClauses: string[] = ['updated_at = NOW()'];
    const params: unknown[] = [];
    const add = (val: unknown) => {
      params.push(val);
      return `$${params.length}`;
    };

    if (dto.roleTitle !== undefined) setClauses.push(`role_title = ${add(dto.roleTitle)}`);
    if (dto.driveType !== undefined) setClauses.push(`drive_type = ${add(dto.driveType)}::drive_type`);
    if (dto.batchYear !== undefined) setClauses.push(`batch_year = ${add(dto.batchYear)}`);
    if (dto.verdict !== undefined) setClauses.push(`verdict = ${add(dto.verdict)}::interview_verdict`);
    if (dto.difficulty !== undefined) setClauses.push(`difficulty = ${add(dto.difficulty)}`);
    if (dto.isAnonymous !== undefined) setClauses.push(`is_anonymous = ${add(dto.isAnonymous)}`);
    if (dto.status !== undefined) setClauses.push(`status = ${add(dto.status)}::post_status`);
    if (dto.summary !== undefined) setClauses.push(`summary = ${add(sanitizeMarkdown(dto.summary))}`);
    if (dto.rounds !== undefined) {
      setClauses.push(`rounds = ${add(JSON.stringify(this.sanitizeRounds(dto.rounds)))}::jsonb`);
    }

    const idParam = add(postId);
    await this.database.getPool().query(
      `UPDATE interview_posts SET ${setClauses.join(', ')} WHERE id = ${idParam}`,
      params,
    );

    if (dto.tagIds !== undefined) {
      await this.database.getPool().query('DELETE FROM post_tags WHERE post_id = $1', [postId]);
      for (const tagId of new Set(dto.tagIds)) {
        await this.database
          .getPool()
          .query(`INSERT INTO post_tags (post_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [
            postId,
            tagId,
          ]);
      }
    }

    if (
      dto.status !== undefined &&
      dto.status !== existing.status &&
      (actor.role === 'FACULTY' || actor.role === 'SUPER_ADMIN')
    ) {
      await this.moderationService.logAuditEvent({
        actorId: actor.userId,
        actorRole: actor.role,
        action: 'POST_STATUS_CHANGED',
        entityType: 'POST',
        entityId: postId,
        metadata: { from: existing.status, to: dto.status },
        ipAddress,
      });
    }

    return this.getPostById(postId, actor);
  }

  async toggleVote(postId: string, actor: AuthenticatedUser): Promise<VoteToggleResponseDto> {
    const client = await this.database.getPool().connect();
    try {
      await client.query('BEGIN');

      const postCheck = await client.query<{ id: string }>(
        'SELECT id FROM interview_posts WHERE id = $1 FOR UPDATE',
        [postId],
      );
      if (!postCheck.rows[0]) {
        await client.query('ROLLBACK');
        throw new NotFoundException('Interview post not found');
      }

      const deleteRes = await client.query(
        'DELETE FROM votes WHERE user_id = $1 AND post_id = $2 RETURNING post_id',
        [actor.userId, postId],
      );

      let hasVoted: boolean;
      let updateRes;
      if ((deleteRes.rowCount ?? 0) > 0) {
        hasVoted = false;
        updateRes = await client.query<{ upvote_count: number }>(
          `
          UPDATE interview_posts
          SET upvote_count = GREATEST(upvote_count - 1, 0)
          WHERE id = $1
          RETURNING upvote_count
          `,
          [postId],
        );
      } else {
        hasVoted = true;
        await client.query('INSERT INTO votes (user_id, post_id) VALUES ($1, $2)', [
          actor.userId,
          postId,
        ]);
        updateRes = await client.query<{ upvote_count: number }>(
          `
          UPDATE interview_posts
          SET upvote_count = upvote_count + 1
          WHERE id = $1
          RETURNING upvote_count
          `,
          [postId],
        );
      }

      await client.query('COMMIT');
      return {
        postId,
        hasVoted,
        upvoteCount: Number(updateRes.rows[0]?.upvote_count ?? 0),
      };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async toggleBookmark(
    postId: string,
    actor: AuthenticatedUser,
  ): Promise<BookmarkToggleResponseDto> {
    const postCheck = await this.database
      .getPool()
      .query<{ id: string }>('SELECT id FROM interview_posts WHERE id = $1', [postId]);
    if (!postCheck.rows[0]) {
      throw new NotFoundException('Interview post not found');
    }

    const deleteRes = await this.database
      .getPool()
      .query('DELETE FROM bookmarks WHERE user_id = $1 AND post_id = $2 RETURNING post_id', [
        actor.userId,
        postId,
      ]);

    if ((deleteRes.rowCount ?? 0) > 0) {
      return { postId, hasBookmarked: false };
    }

    await this.database
      .getPool()
      .query('INSERT INTO bookmarks (user_id, post_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
        actor.userId,
        postId,
      ]);
    return { postId, hasBookmarked: true };
  }

  async createComment(
    postId: string,
    dto: CreateCommentDto,
    actor: AuthenticatedUser,
  ): Promise<CommentDto> {
    const postCheck = await this.database
      .getPool()
      .query<{ id: string }>('SELECT id FROM interview_posts WHERE id = $1', [postId]);
    if (!postCheck.rows[0]) {
      throw new NotFoundException('Interview post not found');
    }

    if (dto.parentId) {
      const parentCheck = await this.database
        .getPool()
        .query<{ id: string }>(
          'SELECT id FROM comments WHERE id = $1 AND post_id = $2',
          [dto.parentId, postId],
        );
      if (!parentCheck.rows[0]) {
        throw new NotFoundException('Parent comment not found on this post');
      }
    }

    const sanitizedBody = sanitizeMarkdown(dto.body);
    const insertRes = await this.database.getPool().query<{
      id: string;
      post_id: string;
      parent_id: string | null;
      body: string;
      is_anonymous: boolean;
      is_hidden: boolean;
      created_at: Date;
      updated_at: Date;
    }>(
      `
      INSERT INTO comments (post_id, author_id, parent_id, body, is_anonymous)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, post_id, parent_id, body, is_anonymous, is_hidden, created_at, updated_at
      `,
      [postId, actor.userId, dto.parentId ?? null, sanitizedBody, dto.isAnonymous],
    );

    const row = insertRes.rows[0]!;
    const names = await this.usersService.getDisplayNamesByIds([actor.userId]);
    const displayName = names.get(actor.userId) ?? 'University Member';

    return {
      id: row.id,
      postId: row.post_id,
      parentId: row.parent_id,
      body: row.body,
      isAnonymous: row.is_anonymous,
      isHidden: row.is_hidden,
      author: serializeAuthor(actor.userId, displayName, row.is_anonymous, actor.role),
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      replies: [],
    };
  }

  async listComments(postId: string, viewer: AuthenticatedUser): Promise<CommentDto[]> {
    const res = await this.database.getPool().query<{
      id: string;
      post_id: string;
      author_id: string;
      parent_id: string | null;
      body: string;
      is_anonymous: boolean;
      is_hidden: boolean;
      created_at: Date;
      updated_at: Date;
    }>(
      `
      SELECT id, post_id, author_id, parent_id, body, is_anonymous, is_hidden, created_at, updated_at
      FROM comments
      WHERE post_id = $1 AND is_hidden = FALSE
      ORDER BY created_at ASC
      `,
      [postId],
    );

    const names = await this.usersService.getDisplayNamesByIds(res.rows.map((r) => r.author_id));
    const nodesById = new Map<string, CommentDto>();
    const roots: CommentDto[] = [];

    for (const row of res.rows) {
      const displayName = names.get(row.author_id) ?? 'University Member';
      nodesById.set(row.id, {
        id: row.id,
        postId: row.post_id,
        parentId: row.parent_id,
        body: row.body,
        isAnonymous: row.is_anonymous,
        isHidden: row.is_hidden,
        author: serializeAuthor(row.author_id, displayName, row.is_anonymous, viewer.role),
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString(),
        replies: [],
      });
    }

    for (const node of nodesById.values()) {
      if (node.parentId && nodesById.has(node.parentId)) {
        nodesById.get(node.parentId)!.replies.push(node);
      } else {
        roots.push(node);
      }
    }

    return roots;
  }

  async verifyPost(
    postId: string,
    actor: AuthenticatedUser,
    ipAddress: string | null,
  ): Promise<PostResponseDto> {
    const updateRes = await this.database.getPool().query<{ id: string }>(
      `
      UPDATE interview_posts
      SET verified_by = $1,
          verified_at = NOW(),
          updated_at = NOW()
      WHERE id = $2
      RETURNING id
      `,
      [actor.userId, postId],
    );

    if (!updateRes.rows[0]) {
      throw new NotFoundException('Interview post not found');
    }

    await this.moderationService.logAuditEvent({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'POST_VERIFIED',
      entityType: 'POST',
      entityId: postId,
      metadata: { verifiedBy: actor.userId },
      ipAddress,
    });

    return this.getPostById(postId, actor);
  }

  /**
   * Cross-module helper (HLD Section 2): lets PlacementModule resolve company metadata
   * without querying `companies` directly.
   */
  async getCompanyById(companyId: string): Promise<{ id: string; name: string; slug: string } | null> {
    const res = await this.database.getPool().query<{ id: string; name: string; slug: string }>(
      `SELECT id, name, slug FROM companies WHERE id = $1`,
      [companyId],
    );
    return res.rows[0] ?? null;
  }

  async getCompanySummariesByIds(
    companyIds: string[],
  ): Promise<Map<string, { id: string; name: string; slug: string }>> {
    const uniqueIds = [...new Set(companyIds.filter((id) => id.length > 0))];
    const map = new Map<string, { id: string; name: string; slug: string }>();
    if (uniqueIds.length === 0) {
      return map;
    }
    const res = await this.database.getPool().query<{ id: string; name: string; slug: string }>(
      `SELECT id, name, slug FROM companies WHERE id = ANY($1::uuid[])`,
      [uniqueIds],
    );
    for (const row of res.rows) {
      map.set(row.id, row);
    }
    return map;
  }

  /**
   * Drive-to-Prep Auto-Linking (FR-3.3, HLD Section 2).
   * Returns published interview experiences and top tags for a company.
   */
  async getCompanyPrepSummary(
    companyId: string,
    viewer: AuthenticatedUser,
  ): Promise<CompanyPrepSummaryDto> {
    const company = await this.getCompanyById(companyId);
    if (!company) {
      throw new NotFoundException('Company not found');
    }

    const searchResult = await this.searchService.searchPostIds({
      companyId,
      page: 1,
      limit: 10,
    });
    const experiences = await this.hydratePosts(searchResult.postIds, viewer, false);

    const topTagsRes = await this.database.getPool().query<{ id: string; name: string; slug: string }>(
      `
      SELECT t.id, t.name, t.slug
      FROM tags t
      JOIN post_tags pt ON pt.tag_id = t.id
      JOIN interview_posts p ON p.id = pt.post_id
      WHERE p.company_id = $1 AND p.status = 'PUBLISHED'::post_status
      GROUP BY t.id, t.name, t.slug
      ORDER BY COUNT(*) DESC, t.name ASC
      LIMIT 8
      `,
      [companyId],
    );

    return {
      company,
      totalPosts: searchResult.total,
      topTags: topTagsRes.rows,
      experiences,
    };
  }

  /**
   * Cross-module helpers for ModerationModule (FR-4.1, HLD Section 2).
   * Keeps interview_posts and comments mutations strictly inside DiscussionModule.
   */
  async getEntityPreview(
    entityType: 'POST' | 'COMMENT',
    entityId: string,
  ): Promise<{ exists: boolean; postId: string | null; title: string | null; snippet: string }> {
    if (entityType === 'POST') {
      const res = await this.database.getPool().query<{
        id: string;
        role_title: string;
        summary: string;
      }>(`SELECT id, role_title, summary FROM interview_posts WHERE id = $1`, [entityId]);
      const row = res.rows[0];
      if (!row) {
        return { exists: false, postId: null, title: null, snippet: '' };
      }
      return {
        exists: true,
        postId: row.id,
        title: row.role_title,
        snippet: row.summary.slice(0, 220),
      };
    }

    const res = await this.database.getPool().query<{
      id: string;
      post_id: string;
      body: string;
    }>(`SELECT id, post_id, body FROM comments WHERE id = $1`, [entityId]);
    const row = res.rows[0];
    if (!row) {
      return { exists: false, postId: null, title: null, snippet: '' };
    }
    return {
      exists: true,
      postId: row.post_id,
      title: 'Comment',
      snippet: row.body.slice(0, 220),
    };
  }

  async listPendingReviewPosts(): Promise<PendingReviewPostDto[]> {
    const res = await this.database.getPool().query<{
      id: string;
      author_id: string;
      role_title: string;
      company_name: string;
      status: PostStatus;
      summary: string;
      is_anonymous: boolean;
      created_at: Date;
    }>(
      `
      SELECT p.id, p.author_id, p.role_title, c.name AS company_name, p.status, p.summary, p.is_anonymous, p.created_at
      FROM interview_posts p
      JOIN companies c ON c.id = p.company_id
      WHERE p.status = 'PENDING_REVIEW'::post_status
      ORDER BY p.created_at ASC
      `,
    );

    const names = await this.usersService.getDisplayNamesByIds(res.rows.map((r) => r.author_id));
    return res.rows.map((row) => ({
      id: row.id,
      roleTitle: row.role_title,
      companyName: row.company_name,
      status: row.status,
      summary: row.summary,
      isAnonymous: row.is_anonymous,
      authorDisplayName: names.get(row.author_id) ?? 'University Member',
      createdAt: new Date(row.created_at).toISOString(),
    }));
  }

  async archivePostByModerator(postId: string): Promise<void> {
    await this.database.getPool().query(
      `
      UPDATE interview_posts
      SET status = 'ARCHIVED'::post_status,
          updated_at = NOW()
      WHERE id = $1
      `,
      [postId],
    );
  }

  async hideCommentByModerator(commentId: string): Promise<void> {
    await this.database.getPool().query(
      `
      UPDATE comments
      SET is_hidden = TRUE,
          updated_at = NOW()
      WHERE id = $1
      `,
      [commentId],
    );
  }
}
