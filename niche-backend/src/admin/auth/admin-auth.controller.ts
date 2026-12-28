import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import type { Request, Response } from 'express';
import { AdminAuthService, toAdminProfile } from '../../admins/application/admin-auth.service.js';
import type { Admin } from '../../admins/domain/admin.js';
import { AuthCookies, publicTokens } from '../../auth/auth-cookies.js';
import { AdminAuthGuard, CurrentAdmin, TrustedOriginGuard } from '../../auth/guards.js';
import { ok } from '../../shared/presentation/http/api-result.js';
import { RateLimit } from '../../shared/presentation/http/rate-limit.guard.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { AdminAuthLogin, AdminAuthLoggedOut, AdminAuthProfile, AdminAuthTokens } from './admin-auth.schemas.js';

export class AdminLoginDto {
  @ApiProperty({ example: 'owner@example.test' }) @IsEmail() @MaxLength(200) email!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(200) password!: string;
}

@ApiTags('Admin / Auth')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(
    private readonly auth: AdminAuthService,
    private readonly cookies: AuthCookies,
  ) {}

  @Post('login')
  @HttpCode(200)
  @RateLimit('AUTH')
  @ApiData(AdminAuthLogin)
  @ApiOperation({ summary: 'Sign in with email and password.' })
  async login(@Body() dto: AdminLoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { admin, tokens } = await this.auth.login(dto.email, dto.password, this.cookies.context(req));
    this.cookies.set('admin', res, tokens);
    return ok({ admin: toAdminProfile(admin), ...publicTokens(tokens) });
  }

  @Post('refresh')
  @HttpCode(200)
  @RateLimit('AUTH')
  @UseGuards(TrustedOriginGuard)
  @ApiData(AdminAuthTokens)
  @ApiOperation({ summary: 'Rotate the refresh cookie and return a new access token.' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      const { tokens } = await this.auth.refresh(this.cookies.read('admin', req), this.cookies.context(req));
      this.cookies.set('admin', res, tokens);
      return ok(publicTokens(tokens));
    } catch (error) {
      this.cookies.clear('admin', res);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(TrustedOriginGuard)
  @ApiData(AdminAuthLoggedOut)
  @ApiOperation({ summary: 'End this session and clear the refresh cookie.' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(this.cookies.read('admin', req));
    this.cookies.clear('admin', res);
    return ok({ loggedOut: true });
  }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(AdminAuthGuard)
  @ApiData(AdminAuthProfile)
  @ApiOperation({ summary: 'The signed-in admin.' })
  me(@CurrentAdmin() admin: Admin) {
    return ok(toAdminProfile(admin));
  }
}
