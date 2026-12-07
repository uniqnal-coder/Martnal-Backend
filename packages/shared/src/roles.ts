import { z } from 'zod';

/** Account roles, lowest first. Stored in `public.profiles.role`. */
export const ROLES = ['customer', 'staff', 'admin', 'super_admin'] as const;
export const roleSchema = z.enum(ROLES);
export type Role = z.infer<typeof roleSchema>;

/** True when `role` is `required` or above (a super admin passes every check). */
export function hasRole(role: Role, required: Role): boolean {
  return ROLES.indexOf(role) >= ROLES.indexOf(required);
}

export const MEMBERSHIPS = ['standard', 'premium'] as const;
export type Membership = (typeof MEMBERSHIPS)[number];
