import { Body, Controller, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AuthCookies, publicTokens } from '../../auth/auth-cookies.js';
import { CurrentCustomer, CustomerAuthGuard, TrustedOriginGuard } from '../../auth/guards.js';
import { CustomerAuthService } from '../../customers/application/customer-auth.service.js';
import type { Customer } from '../../customers/domain/customer.js';
import { RateLimit } from '../../shared/presentation/http/rate-limit.guard.js';
import { ok } from '../../shared/presentation/http/api-result.js';
import { customerView } from '../views.js';
import { CompleteRegistrationDto, RequestOtpDto, VerifyOtpDto } from './customer-auth.dto.js';
import { ApiData } from '../../shared/swagger/api-data.js';
import { CustomerAccessToken, CustomerLoggedOut, CustomerOtpRequested, CustomerOtpVerified, CustomerSignedIn } from './customer-auth.schemas.js';

@ApiTags('Customer / Auth')
@Controller('customer/auth')
export class CustomerAuthController {
  constructor(
    private readonly auth: CustomerAuthService,
    private readonly cookies: AuthCookies,
  ) {}

  @Post('otp/request')
  @HttpCode(200)
  @RateLimit('OTP')
  @ApiData(CustomerOtpRequested)
  @ApiOperation({ summary: 'Send a one-time code to the phone (WhatsApp, SMS fallback).' })
  async requestOtp(@Body() dto: RequestOtpDto, @Req() req: Request) {
    return ok(await this.auth.requestOtp(dto.phone, this.cookies.context(req)));
  }

  @Post('otp/verify')
  @HttpCode(200)
  @RateLimit('AUTH')
  @ApiData(CustomerOtpVerified)
  @ApiOperation({
    summary: 'Verify the code. Existing customers are signed in; new ones get a registrationToken.',
  })
  async verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.verifyOtp(dto.phone, dto.code, this.cookies.context(req));
    if (result.isNewUser) {
      return ok({
        isNewUser: true,
        registrationToken: result.registrationToken,
        registrationExpiresIn: result.registrationExpiresIn,
      });
    }
    this.cookies.set('customer', res, result.tokens);
    return ok({ isNewUser: false, customer: customerView(result.customer), ...publicTokens(result.tokens) });
  }

  @Post('register/complete')
  @RateLimit('AUTH')
  @ApiData(CustomerSignedIn, { status: 201 })
  @ApiOperation({ summary: 'Create the account (name and first address) after phone verification.' })
  async complete(
    @Body() dto: CompleteRegistrationDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { customer, tokens } = await this.auth.completeRegistration(dto, this.cookies.context(req));
    this.cookies.set('customer', res, tokens);
    return ok({ customer: customerView(customer), ...publicTokens(tokens) });
  }

  @Post('refresh')
  @HttpCode(200)
  @RateLimit('AUTH')
  @UseGuards(TrustedOriginGuard)
  @ApiData(CustomerAccessToken)
  @ApiOperation({ summary: 'Rotate the refresh cookie and return a new access token.' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      const { tokens } = await this.auth.refresh(this.cookies.read('customer', req), this.cookies.context(req));
      this.cookies.set('customer', res, tokens);
      return ok(publicTokens(tokens));
    } catch (error) {
      this.cookies.clear('customer', res);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(TrustedOriginGuard)
  @ApiData(CustomerLoggedOut)
  @ApiOperation({ summary: 'End this session and clear the refresh cookie.' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(this.cookies.read('customer', req));
    this.cookies.clear('customer', res);
    return ok({ loggedOut: true });
  }

  @Post('logout-all')
  @HttpCode(200)
  @ApiBearerAuth()
  @UseGuards(CustomerAuthGuard, TrustedOriginGuard)
  @ApiData(CustomerLoggedOut)
  @ApiOperation({ summary: 'End every session of this customer on all devices.' })
  async logoutAll(@CurrentCustomer() customer: Customer, @Res({ passthrough: true }) res: Response) {
    await this.auth.logoutAll(customer.id);
    this.cookies.clear('customer', res);
    return ok({ loggedOut: true });
  }
}
