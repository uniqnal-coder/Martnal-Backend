import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { DomainError } from '../../../core/domain/domain-error';
import type { TokenClaims } from '../domain/auth-user';
import type { TokenVerifier } from '../domain/ports';

export interface SupabaseTokenVerifierOptions {
  /** `https://<ref>.supabase.co/auth/v1` */
  issuer: string;
  /** Legacy HS256 projects only. */
  hsSecret?: string;
  /** Public keys for ES256/RS256 tokens; defaults to the project's JWKS endpoint. */
  jwks?: JWTVerifyGetKey;
}

/**
 * Verifies Supabase access tokens (same rules as the other Nal backends):
 * asymmetric keys (current Supabase default) against the project's JWKS,
 * legacy HS256 tokens with SUPABASE_JWT_SECRET.
 */
export class SupabaseTokenVerifier implements TokenVerifier {
  private readonly secret?: Uint8Array;
  private jwks?: JWTVerifyGetKey;

  constructor(private readonly options: SupabaseTokenVerifierOptions) {
    if (options.hsSecret) this.secret = new TextEncoder().encode(options.hsSecret);
    this.jwks = options.jwks;
  }

  async verify(token: string): Promise<TokenClaims> {
    let alg: string | undefined;
    try {
      alg = decodeProtectedHeader(token).alg;
    } catch {
      throw DomainError.unauthenticated('Malformed access token');
    }

    const options = { issuer: this.options.issuer, audience: 'authenticated' };
    let payload;
    try {
      ({ payload } =
        alg === 'HS256'
          ? await jwtVerify(token, this.requireSecret(), { ...options, algorithms: ['HS256'] })
          : await jwtVerify(token, this.getJwks(), options));
    } catch (error) {
      if (error instanceof DomainError) throw error;
      throw DomainError.unauthenticated('Invalid or expired access token');
    }
    if (!payload.sub) throw DomainError.unauthenticated('Access token has no subject');
    return {
      userId: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : null,
    };
  }

  private requireSecret(): Uint8Array {
    if (!this.secret) {
      throw DomainError.unauthenticated('HS256 tokens need SUPABASE_JWT_SECRET on the API');
    }
    return this.secret;
  }

  private getJwks(): JWTVerifyGetKey {
    this.jwks ??= createRemoteJWKSet(new URL(`${this.options.issuer}/.well-known/jwks.json`));
    return this.jwks;
  }
}

/** Used until a Supabase project is configured: every signed-in route answers 503. */
export class UnconfiguredTokenVerifier implements TokenVerifier {
  verify(): Promise<TokenClaims> {
    return Promise.reject(
      DomainError.unavailable('Sign-in is not configured on this server (SUPABASE_URL is missing)'),
    );
  }
}
