import type { Role } from '@martnal/shared';

/** The signed-in user, attached to the request once the access token is verified. */
export interface AuthUser {
  id: string;
  email: string | null;
  role: Role;
  /** Set while a moderator has suspended the account: it can read but not post or send. */
  suspendedUntil?: Date | null;
}

/** What a verified access token tells us. */
export interface TokenClaims {
  userId: string;
  email: string | null;
}
