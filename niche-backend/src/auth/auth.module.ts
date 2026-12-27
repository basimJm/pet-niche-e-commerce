import { Module } from '@nestjs/common';
import { AdminsModule } from '../admins/admins.module.js';
import { CustomersModule } from '../customers/customers.module.js';
import { SessionsModule } from '../sessions/sessions.module.js';
import { AuthCookies } from './auth-cookies.js';
import { AdminAuthGuard, CustomerAuthGuard, TrustedOriginGuard } from './guards.js';

@Module({
  imports: [SessionsModule, CustomersModule, AdminsModule],
  providers: [AuthCookies, CustomerAuthGuard, AdminAuthGuard, TrustedOriginGuard],
  exports: [
    AuthCookies,
    CustomerAuthGuard,
    AdminAuthGuard,
    TrustedOriginGuard,
    SessionsModule,
    CustomersModule,
    AdminsModule,
  ],
})
export class AuthModule {}
