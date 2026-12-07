import type { Role } from '@martnal/shared';
import type { TokenClaims } from './auth-user';

/** Checks an access token's signature, issuer, audience and expiry. */
export interface TokenVerifier {
  verify(token: string): Promise<TokenClaims>;
}
export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER');

/** Reads a user's role. `null` when the user has no profile row (yet). */
export interface UserRoleRepository {
  findRole(userId: string): Promise<Role | null>;
  /** Until when the account is suspended (null when it is not); optional for simple fakes. */
  suspendedUntil?(userId: string): Promise<Date | null>;
}
export const USER_ROLE_REPOSITORY = Symbol('USER_ROLE_REPOSITORY');
