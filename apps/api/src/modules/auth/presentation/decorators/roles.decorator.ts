import { SetMetadata } from '@nestjs/common';
import type { Role } from '@martnal/shared';

export const MIN_ROLE_KEY = 'minRole';
/** The signed-in user needs at least this role (customer < staff < admin < super_admin). */
export const MinRole = (role: Role): MethodDecorator & ClassDecorator =>
  SetMetadata(MIN_ROLE_KEY, role);
