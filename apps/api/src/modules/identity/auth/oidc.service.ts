import { createHash, randomBytes } from 'node:crypto';
import {
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { UserRole } from '@gradagora/contracts';
import { DatabaseService } from '../../../common/infra/database.service';
import { isEmailDomainAllowed, parseAllowedDomains } from './domain-whitelist.util';

interface OidcDiscoveryDocument {
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint?: string;
}

interface OidcTokenResponse {
  access_token?: string;
  id_token?: string;
}

interface OidcIdTokenClaims {
  sub?: string;
  email?: string;
  name?: string;
  preferred_username?: string;
}

export interface UpsertedSsoUser {
  id: string;
  role: UserRole;
}

@Injectable()
export class OidcService {
  constructor(
    private readonly configService: ConfigService,
    private readonly database: DatabaseService,
  ) {}

  getAllowedDomains(): string[] {
    return parseAllowedDomains(
      this.configService.get<string>('ALLOWED_EMAIL_DOMAINS') ?? 'university.edu.local',
    );
  }

  assertEmailDomainAllowed(email: string): void {
    const allowedDomains = this.getAllowedDomains();
    if (!isEmailDomainAllowed(email, allowedDomains)) {
      throw new ForbiddenException(
        'Email domain is not authorized for this university platform',
      );
    }
  }

  generatePkcePair(): { state: string; codeVerifier: string; codeChallenge: string } {
    const state = randomBytes(16).toString('base64url');
    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    return { state, codeVerifier, codeChallenge };
  }

  private getOidcConfig() {
    const issuerUrl = this.configService.get<string>('OIDC_ISSUER_URL')?.trim();
    const clientId = this.configService.get<string>('OIDC_CLIENT_ID')?.trim();
    const clientSecret = this.configService.get<string>('OIDC_CLIENT_SECRET')?.trim();
    const redirectUri =
      this.configService.get<string>('OIDC_REDIRECT_URI')?.trim() ??
      'http://localhost:3001/api/v1/auth/sso/callback';

    if (!issuerUrl || !clientId) {
      throw new ServiceUnavailableException(
        'OIDC SSO is not configured. Set OIDC_ISSUER_URL and OIDC_CLIENT_ID or use dev login in development.',
      );
    }

    return {
      issuerUrl: issuerUrl.replace(/\/+$/, ''),
      clientId,
      clientSecret,
      redirectUri,
    };
  }

  private async fetchDiscovery(issuerUrl: string): Promise<OidcDiscoveryDocument> {
    const res = await fetch(`${issuerUrl}/.well-known/openid-configuration`);
    if (!res.ok) {
      throw new ServiceUnavailableException('Failed to fetch OIDC discovery document');
    }
    return (await res.json()) as OidcDiscoveryDocument;
  }

  async buildAuthorizationUrl(state: string, codeChallenge: string): Promise<string> {
    const cfg = this.getOidcConfig();
    const discovery = await this.fetchDiscovery(cfg.issuerUrl);
    const url = new URL(discovery.authorization_endpoint);
    url.searchParams.set('client_id', cfg.clientId);
    url.searchParams.set('redirect_uri', cfg.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);
    url.searchParams.set('code_challenge', codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    return url.toString();
  }

  async handleCallback(code: string, codeVerifier: string): Promise<UpsertedSsoUser> {
    const cfg = this.getOidcConfig();
    const discovery = await this.fetchDiscovery(cfg.issuerUrl);

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: cfg.redirectUri,
      client_id: cfg.clientId,
      code_verifier: codeVerifier,
    });
    if (cfg.clientSecret) {
      body.set('client_secret', cfg.clientSecret);
    }

    const tokenRes = await fetch(discovery.token_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    if (!tokenRes.ok) {
      throw new UnauthorizedException('OIDC authorization code exchange failed');
    }

    const tokenJson = (await tokenRes.json()) as OidcTokenResponse;
    if (!tokenJson.id_token) {
      throw new UnauthorizedException('OIDC provider did not return an id_token');
    }

    const parts = tokenJson.id_token.split('.');
    if (parts.length !== 3 || !parts[1]) {
      throw new UnauthorizedException('Malformed OIDC id_token');
    }

    const claims = JSON.parse(
      Buffer.from(parts[1], 'base64url').toString('utf8'),
    ) as OidcIdTokenClaims;
    const email = (claims.email ?? claims.preferred_username ?? '').trim().toLowerCase();
    const subjectId = claims.sub?.trim();
    const fullName = claims.name?.trim() || email.split('@')[0] || 'University User';

    if (!email || !subjectId) {
      throw new UnauthorizedException('OIDC id_token missing required email or sub claim');
    }

    this.assertEmailDomainAllowed(email);

    const result = await this.database.getPool().query<{ id: string; role: UserRole }>(
      `
      INSERT INTO users (email, full_name, role, sso_provider, sso_subject_id)
      VALUES ($1, $2, 'STUDENT'::user_role, $3, $4)
      ON CONFLICT (email) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        sso_subject_id = EXCLUDED.sso_subject_id,
        updated_at = NOW()
      RETURNING id, role
      `,
      [email, fullName, cfg.issuerUrl, subjectId],
    );

    const user = result.rows[0];
    if (!user) {
      throw new UnauthorizedException('Failed to provision SSO user');
    }
    return user;
  }

  async findSeededUserByRole(role: UserRole): Promise<{ id: string; email: string; role: UserRole }> {
    const result = await this.database.getPool().query<{
      id: string;
      email: string;
      role: UserRole;
    }>(
      `
      SELECT id, email, role
      FROM users
      WHERE role = $1::user_role AND is_active = TRUE
      ORDER BY created_at ASC
      LIMIT 1
      `,
      [role],
    );

    const user = result.rows[0];
    if (!user) {
      throw new UnauthorizedException(`No active user found for role ${role}. Run pnpm db:seed.`);
    }
    this.assertEmailDomainAllowed(user.email);
    return user;
  }
}
