import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hasRole, type Role } from '@martnal/shared';
import { DomainError } from '../../../core/domain/domain-error';
import { MIN_ROLE_KEY } from './decorators/roles.decorator';
import type { AuthenticatedRequest } from './jwt-auth.guard';

/** Enforces `@MinRole()`. Runs after JwtAuthGuard. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Role | undefined>(MIN_ROLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user) throw DomainError.unauthenticated();
    if (!hasRole(user.role, required)) throw DomainError.forbidden();
    return true;
  }
}
