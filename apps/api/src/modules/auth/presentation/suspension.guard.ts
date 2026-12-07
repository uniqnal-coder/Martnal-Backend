import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { DomainError } from '../../../core/domain/domain-error';
import type { AuthUser } from '../domain/auth-user';

interface GuardedRequest {
  method: string;
  path?: string;
  url?: string;
  user?: AuthUser;
}

/**
 * A suspended account can still sign in, read, and delete itself, but cannot order, review
 * or change anything until the suspension ends.
 */
@Injectable()
export class SuspensionGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const request = context.switchToHttp().getRequest<GuardedRequest>();
    const until = request.user?.suspendedUntil;
    if (!until || until <= new Date()) return true;
    const path = (request.path ?? request.url ?? '').split('?')[0] ?? '';
    if (request.method === 'GET' || (request.method === 'DELETE' && path.endsWith('/me')))
      return true;
    throw DomainError.forbidden(
      `Your account is suspended until ${until.toISOString().slice(0, 10)}. You can still browse and see your orders.`,
    );
  }
}
