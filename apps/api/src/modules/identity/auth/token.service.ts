import { createHash, randomBytes } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { UserRole } from '@gradagora/contracts';
import { DatabaseService } from '../../../common/infra/database.service';
import { JsonLoggerService } from '../../../common/logger/json-logger.service';

export const REFRESH_COOKIE_NAME = 'gradagora_refresh_token';
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

export function hashRefreshToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export interface IssuedTokenPair {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: Date;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly database: DatabaseService,
    private readonly logger: JsonLoggerService,
  ) {}

  private getJwtSecret(): string {
    return this.configService.get<string>('JWT_SECRET') ?? 'dev-insecure-change-me-secret-key-32';
  }

  private getRefreshTtlDays(): number {
    const raw = Number(this.configService.get<string>('REFRESH_TOKEN_TTL_DAYS') ?? 7);
    return Number.isFinite(raw) && raw > 0 ? raw : 7;
  }

  getCookieSecure(): boolean {
    const raw = this.configService.get<string>('COOKIE_SECURE');
    if (raw === undefined || raw === '') {
      return true;
    }
    return raw.toLowerCase() !== 'false';
  }

  async signAccessToken(userId: string, role: UserRole): Promise<string> {
    return this.jwtService.signAsync(
      { sub: userId, role },
      {
        secret: this.getJwtSecret(),
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      },
    );
  }

  async issueTokenPair(userId: string, role: UserRole): Promise<IssuedTokenPair> {
    const accessToken = await this.signAccessToken(userId, role);
    const refreshToken = randomBytes(32).toString('base64url');
    const tokenHash = hashRefreshToken(refreshToken);
    const refreshExpiresAt = new Date(Date.now() + this.getRefreshTtlDays() * 24 * 60 * 60 * 1000);

    await this.database.getPool().query(
      `
      INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
      VALUES ($1, $2, $3)
      `,
      [userId, tokenHash, refreshExpiresAt],
    );

    return {
      accessToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshToken,
      refreshExpiresAt,
    };
  }

  /**
   * Strict refresh token rotation with reuse detection (NFR-SEC-01):
   * - If token is unknown or expired -> 401
   * - If token was already revoked -> REUSE DETECTED -> revoke all active tokens for that user -> 401
   * - Otherwise -> atomically revoke old token and insert a new refresh token
   */
  async rotateRefreshToken(rawRefreshToken: string): Promise<{
    userId: string;
    role: UserRole;
    tokens: IssuedTokenPair;
  }> {
    const tokenHash = hashRefreshToken(rawRefreshToken);
    const client = await this.database.getPool().connect();

    try {
      await client.query('BEGIN');

      const existingRes = await client.query<{
        id: string;
        user_id: string;
        expires_at: Date;
        revoked_at: Date | null;
        role: UserRole;
        is_active: boolean;
      }>(
        `
        SELECT rt.id, rt.user_id, rt.expires_at, rt.revoked_at, u.role, u.is_active
        FROM refresh_tokens rt
        JOIN users u ON u.id = rt.user_id
        WHERE rt.token_hash = $1
        FOR UPDATE
        `,
        [tokenHash],
      );

      const row = existingRes.rows[0];
      if (!row) {
        await client.query('ROLLBACK');
        throw new UnauthorizedException('Invalid refresh token');
      }

      if (row.revoked_at !== null) {
        // Reuse detected: invalidate all active sessions for this user.
        await client.query(
          `
          UPDATE refresh_tokens
          SET revoked_at = NOW()
          WHERE user_id = $1 AND revoked_at IS NULL
          `,
          [row.user_id],
        );
        await client.query('COMMIT');
        this.logger.warn(
          'Refresh token reuse detected; revoked all active tokens for user',
          { userId: row.user_id },
        );
        throw new UnauthorizedException('Refresh token reuse detected; please sign in again');
      }

      if (!row.is_active || new Date(row.expires_at).getTime() <= Date.now()) {
        await client.query(
          `UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1`,
          [row.id],
        );
        await client.query('COMMIT');
        throw new UnauthorizedException('Refresh token expired or user inactive');
      }

      await client.query(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1`, [row.id]);

      const newRefreshToken = randomBytes(32).toString('base64url');
      const newHash = hashRefreshToken(newRefreshToken);
      const refreshExpiresAt = new Date(
        Date.now() + this.getRefreshTtlDays() * 24 * 60 * 60 * 1000,
      );

      await client.query(
        `
        INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
        VALUES ($1, $2, $3)
        `,
        [row.user_id, newHash, refreshExpiresAt],
      );

      await client.query('COMMIT');

      const accessToken = await this.signAccessToken(row.user_id, row.role);

      return {
        userId: row.user_id,
        role: row.role,
        tokens: {
          accessToken,
          expiresIn: ACCESS_TOKEN_TTL_SECONDS,
          refreshToken: newRefreshToken,
          refreshExpiresAt,
        },
      };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async revokeRefreshToken(rawRefreshToken: string): Promise<void> {
    const tokenHash = hashRefreshToken(rawRefreshToken);
    await this.database.getPool().query(
      `
      UPDATE refresh_tokens
      SET revoked_at = NOW()
      WHERE token_hash = $1 AND revoked_at IS NULL
      `,
      [tokenHash],
    );
  }
}
