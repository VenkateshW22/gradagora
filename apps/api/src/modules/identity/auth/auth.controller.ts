import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  DevSsoLoginRequestSchema,
  type AccessTokenResponse,
  type DevSsoLoginRequest,
} from '@gradagora/contracts';
import type { Request, Response } from 'express';
import { Public } from '../../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../../common/pipes/zod-validation.pipe';
import { UsersService } from '../users/users.service';
import { OidcService } from './oidc.service';
import { REFRESH_COOKIE_NAME, TokenService } from './token.service';

const SSO_STATE_COOKIE = 'gradagora_sso_state';
const SSO_VERIFIER_COOKIE = 'gradagora_sso_verifier';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly oidcService: OidcService,
    private readonly tokenService: TokenService,
    private readonly usersService: UsersService,
    private readonly configService: ConfigService,
  ) {}

  private setRefreshCookie(res: Response, token: string, expiresAt: Date): void {
    res.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: this.tokenService.getCookieSecure(),
      sameSite: 'strict',
      path: '/api/v1/auth',
      expires: expiresAt,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: this.tokenService.getCookieSecure(),
      sameSite: 'strict',
      path: '/api/v1/auth',
    });
  }

  @Public()
  @Get('sso/login')
  @ApiOperation({ summary: 'Initiate University OIDC SSO login redirect' })
  async ssoLogin(@Res() res: Response): Promise<void> {
    const { state, codeVerifier, codeChallenge } = this.oidcService.generatePkcePair();
    const authUrl = await this.oidcService.buildAuthorizationUrl(state, codeChallenge);
    const cookieOpts = {
      httpOnly: true,
      secure: this.tokenService.getCookieSecure(),
      sameSite: 'lax' as const,
      maxAge: 10 * 60 * 1000,
      path: '/api/v1/auth/sso',
    };
    res.cookie(SSO_STATE_COOKIE, state, cookieOpts);
    res.cookie(SSO_VERIFIER_COOKIE, codeVerifier, cookieOpts);
    res.redirect(authUrl);
  }

  @Public()
  @Get('sso/callback')
  @ApiOperation({ summary: 'Handle OIDC callback, enforce domain whitelist, set refresh cookie' })
  async ssoCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const expectedState = cookies[SSO_STATE_COOKIE];
    const codeVerifier = cookies[SSO_VERIFIER_COOKIE];

    res.clearCookie(SSO_STATE_COOKIE, { path: '/api/v1/auth/sso' });
    res.clearCookie(SSO_VERIFIER_COOKIE, { path: '/api/v1/auth/sso' });

    if (!code || !state || !expectedState || !codeVerifier || state !== expectedState) {
      throw new UnauthorizedException('Invalid or missing SSO state/code parameters');
    }

    const ssoUser = await this.oidcService.handleCallback(code, codeVerifier);
    const tokens = await this.tokenService.issueTokenPair(ssoUser.id, ssoUser.role);
    this.setRefreshCookie(res, tokens.refreshToken, tokens.refreshExpiresAt);

    const webAppUrl =
      this.configService.get<string>('WEB_APP_URL')?.trim().replace(/\/+$/, '') ??
      'http://localhost:3000';
    res.redirect(`${webAppUrl}/auth/callback?status=success`);
  }

  @Public()
  @Post('sso/dev-login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Development-only mock SSO login for testing all 5 seeded roles' })
  @ApiResponse({ status: 200, description: 'Returns access token and sets refresh cookie' })
  @ApiResponse({ status: 404, description: 'Disabled outside NODE_ENV=development' })
  async devLogin(
    @Body(new ZodValidationPipe(DevSsoLoginRequestSchema)) body: DevSsoLoginRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenResponse> {
    if (process.env.NODE_ENV !== 'development') {
      throw new NotFoundException('Endpoint not available');
    }

    const seededUser = await this.oidcService.findSeededUserByRole(body.role);
    const tokens = await this.tokenService.issueTokenPair(seededUser.id, seededUser.role);
    this.setRefreshCookie(res, tokens.refreshToken, tokens.refreshExpiresAt);

    const user = await this.usersService.getUserProfile(seededUser.id);
    return {
      accessToken: tokens.accessToken,
      expiresIn: tokens.expiresIn,
      user,
    };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate HttpOnly refresh cookie and issue new 15-min JWT' })
  @ApiResponse({ status: 200, description: 'New access token issued and refresh cookie rotated' })
  @ApiResponse({ status: 401, description: 'Missing, invalid, expired, or reused refresh token' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AccessTokenResponse> {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const rawRefreshToken = cookies[REFRESH_COOKIE_NAME];
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Missing refresh token cookie');
    }

    const { userId, tokens } = await this.tokenService.rotateRefreshToken(rawRefreshToken);
    this.setRefreshCookie(res, tokens.refreshToken, tokens.refreshExpiresAt);

    const user = await this.usersService.getUserProfile(userId);
    return {
      accessToken: tokens.accessToken,
      expiresIn: tokens.expiresIn,
      user,
    };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke current refresh token and clear refresh cookie' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const rawRefreshToken = cookies[REFRESH_COOKIE_NAME];
    if (rawRefreshToken) {
      await this.tokenService.revokeRefreshToken(rawRefreshToken);
    }
    this.clearRefreshCookie(res);
  }
}
