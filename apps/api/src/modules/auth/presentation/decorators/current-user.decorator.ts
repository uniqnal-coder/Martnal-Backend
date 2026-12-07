import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthUser } from '../../domain/auth-user';
import type { AuthenticatedRequest } from '../jwt-auth.guard';

/** The signed-in user (routes behind JwtAuthGuard always have one). */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): AuthUser | undefined =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
