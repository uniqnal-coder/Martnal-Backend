import type { AuthUser } from '../domain/auth-user';
import type { TokenVerifier, UserRoleRepository } from '../domain/ports';

/** Access token -> signed-in user with their role. Plain class: no framework, no database. */
export class AuthenticateUseCase {
  constructor(
    private readonly verifier: TokenVerifier,
    private readonly roles: UserRoleRepository,
  ) {}

  async execute(token: string): Promise<AuthUser> {
    const claims = await this.verifier.verify(token);
    const role = (await this.roles.findRole(claims.userId)) ?? 'customer';
    const suspendedUntil = (await this.roles.suspendedUntil?.(claims.userId)) ?? null;
    return { id: claims.userId, email: claims.email, role, suspendedUntil };
  }
}
