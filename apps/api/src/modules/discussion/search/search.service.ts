import { Injectable } from '@nestjs/common';
import type { PostQueryFilterDto, PostStatus } from '@gradagora/contracts';
import { DatabaseService } from '../../../common/infra/database.service';

export const SEARCH_SERVICE = Symbol('SEARCH_SERVICE');

export interface SearchPostsResult {
  postIds: string[];
  total: number;
}

export interface SearchService {
  searchPostIds(filter: PostQueryFilterDto): Promise<SearchPostsResult>;
}

/**
 * PostgreSQL 16 Full-Text & Faceted Search implementation (ADR-003, NFR-PERF-02).
 * Uses `search_vector` TSVECTOR generated column + GIN index.
 * Wrapped behind SearchService so Meilisearch can be swapped in without changing controllers.
 */
@Injectable()
export class PostgresSearchService implements SearchService {
  constructor(private readonly database: DatabaseService) {}

  async searchPostIds(filter: PostQueryFilterDto): Promise<SearchPostsResult> {
    const conditions: string[] = [`p.status = $1::post_status`];
    const params: unknown[] = ['PUBLISHED' satisfies PostStatus];

    const pushParam = (value: unknown): string => {
      params.push(value);
      return `$${params.length}`;
    };

    let rankExpr = '0';
    if (filter.q && filter.q.trim().length > 0) {
      const qParam = pushParam(filter.q.trim());
      conditions.push(`p.search_vector @@ plainto_tsquery('english', ${qParam})`);
      rankExpr = `ts_rank(p.search_vector, plainto_tsquery('english', ${qParam}))`;
    }

    if (filter.companyId) {
      conditions.push(`p.company_id = ${pushParam(filter.companyId)}::uuid`);
    }

    if (filter.verdict) {
      conditions.push(`p.verdict = ${pushParam(filter.verdict)}::interview_verdict`);
    }

    if (filter.difficulty !== undefined) {
      conditions.push(`p.difficulty = ${pushParam(filter.difficulty)}::smallint`);
    }

    if (filter.batchYear !== undefined) {
      conditions.push(`p.batch_year = ${pushParam(filter.batchYear)}::smallint`);
    }

    if (filter.verifiedOnly === true) {
      conditions.push(`p.verified_at IS NOT NULL`);
    }

    if (filter.tag && filter.tag.trim().length > 0) {
      const tagParam = pushParam(filter.tag.trim().toLowerCase());
      conditions.push(`
        EXISTS (
          SELECT 1
          FROM post_tags pt
          JOIN tags t ON t.id = pt.tag_id
          WHERE pt.post_id = p.id
            AND (LOWER(t.slug) = ${tagParam} OR LOWER(t.name) = ${tagParam})
        )
      `);
    }

    const whereClause = conditions.join(' AND ');
    const countRes = await this.database.getPool().query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM interview_posts p WHERE ${whereClause}`,
      params,
    );
    const total = Number(countRes.rows[0]?.total ?? 0);

    const offset = (filter.page - 1) * filter.limit;
    const limitParam = pushParam(filter.limit);
    const offsetParam = pushParam(offset);

    const idsRes = await this.database.getPool().query<{ id: string }>(
      `
      SELECT p.id
      FROM interview_posts p
      WHERE ${whereClause}
      ORDER BY ${filter.q ? `${rankExpr} DESC, ` : ''}p.created_at DESC
      LIMIT ${limitParam} OFFSET ${offsetParam}
      `,
      params,
    );

    return {
      postIds: idsRes.rows.map((r) => r.id),
      total,
    };
  }
}
