import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import type { Env } from '../../config/env';
import { SUPABASE_ADMIN, type SupabaseAdmin } from '../../infrastructure/supabase/supabase.module';
import { AuthenticateUseCase } from './application/authenticate.use-case';
import {
  TOKEN_VERIFIER,
  USER_ROLE_REPOSITORY,
  type TokenVerifier,
  type UserRoleRepository,
} from './domain/ports';
import {
  SupabaseTokenVerifier,
  UnconfiguredTokenVerifier,
} from './infrastructure/supabase-token.verifier';
import { SupabaseUserRoleRepository } from './infrastructure/supabase-user-role.repository';
import { JwtAuthGuard } from './presentation/jwt-auth.guard';
import { RolesGuard } from './presentation/roles.guard';
import { SuspensionGuard } from './presentation/suspension.guard';

/** Wires the auth ports to their Supabase adapters and installs the global guards. */
@Module({
  providers: [
    {
      provide: TOKEN_VERIFIER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): TokenVerifier => {
        const url = config.get('SUPABASE_URL', { infer: true });
        if (!url) return new UnconfiguredTokenVerifier();
        return new SupabaseTokenVerifier({
          issuer: `${url.replace(/\/$/, '')}/auth/v1`,
          hsSecret: config.get('SUPABASE_JWT_SECRET', { infer: true }),
        });
      },
    },
    {
      provide: USER_ROLE_REPOSITORY,
      inject: [SUPABASE_ADMIN],
      useFactory: (db: SupabaseAdmin): UserRoleRepository => new SupabaseUserRoleRepository(db),
    },
    {
      provide: AuthenticateUseCase,
      inject: [TOKEN_VERIFIER, USER_ROLE_REPOSITORY],
      useFactory: (verifier: TokenVerifier, roles: UserRoleRepository) =>
        new AuthenticateUseCase(verifier, roles),
    },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: SuspensionGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [AuthenticateUseCase],
})
export class AuthModule {}
