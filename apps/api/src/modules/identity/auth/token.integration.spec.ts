import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../../../common/infra/database.service';
import { JsonLoggerService } from '../../../common/logger/json-logger.service';
import { hashRefreshToken, TokenService } from './token.service';

describe('TokenService (PostgreSQL integration)', () => {
  const config = new ConfigService({
    DATABASE_URL:
      process.env.DATABASE_URL ??
      'postgresql://gradagora:gradagora_dev_password@localhost:5432/gradagora',
    JWT_SECRET: 'integration-test-secret-key-32-chars!!',
    REFRESH_TOKEN_TTL_DAYS: '7',
  });
  const database = new DatabaseService(config);
  const logger = new JsonLoggerService();
  const jwtService = new JwtService({});
  const tokenService = new TokenService(jwtService, config, database, logger);

  let testUserId: string;

  beforeAll(async () => {
    const res = await database.getPool().query<{ id: string }>(
      `
      INSERT INTO users (email, full_name, role, sso_provider, sso_subject_id)
      VALUES ($1, 'Token Test User', 'STUDENT'::user_role, 'test', $2)
      RETURNING id
      `,
      [`tokentest.${Date.now()}@university.edu.local`, `tok-sub-${Date.now()}`],
    );
    testUserId = res.rows[0]!.id;
  });

  afterAll(async () => {
    await database.getPool().query('DELETE FROM users WHERE id = $1', [testUserId]);
    await database.onModuleDestroy();
  });

  it('stores only hashed refresh tokens, rotates cleanly, and detects reuse', async () => {
    const initial = await tokenService.issueTokenPair(testUserId, 'STUDENT');

    // Stored hash only — raw token must not appear in DB.
    const storedRes = await database.getPool().query<{ token_hash: string }>(
      'SELECT token_hash FROM refresh_tokens WHERE user_id = $1',
      [testUserId],
    );
    expect(storedRes.rows[0]?.token_hash).toBe(hashRefreshToken(initial.refreshToken));
    expect(storedRes.rows[0]?.token_hash).not.toBe(initial.refreshToken);

    // Rotate once: old token is revoked, new token works.
    const rotated = await tokenService.rotateRefreshToken(initial.refreshToken);
    expect(rotated.userId).toBe(testUserId);
    expect(rotated.tokens.refreshToken).not.toBe(initial.refreshToken);

    // Issue a second active session so we can verify reuse revokes ALL active tokens.
    const secondSession = await tokenService.issueTokenPair(testUserId, 'STUDENT');

    // Reuse the revoked initial token -> must throw 401 and revoke all active sessions.
    await expect(tokenService.rotateRefreshToken(initial.refreshToken)).rejects.toThrow(
      UnauthorizedException,
    );

    const activeCountRes = await database.getPool().query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM refresh_tokens WHERE user_id = $1 AND revoked_at IS NULL',
      [testUserId],
    );
    expect(Number(activeCountRes.rows[0]?.count ?? -1)).toBe(0);

    // Both previously active tokens are now unusable.
    await expect(tokenService.rotateRefreshToken(rotated.tokens.refreshToken)).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(tokenService.rotateRefreshToken(secondSession.refreshToken)).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
