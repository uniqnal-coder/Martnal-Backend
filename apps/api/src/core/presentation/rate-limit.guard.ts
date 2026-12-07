import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

interface ThrottledRequest {
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The `sub` of a bearer token, without verifying it (only used to pick a rate-limit bucket). */
function tokenSubject(authorization: string | undefined): string | null {
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : null;
  const payload = token?.split('.')[1];
  if (!payload) return null;
  try {
    const sub = (JSON.parse(Buffer.from(payload, 'base64url').toString()) as { sub?: unknown }).sub;
    return typeof sub === 'string' && sub.length <= 64 ? sub : null;
  } catch {
    return null;
  }
}

/**
 * Rate limits per person, not per proxy. Behind Caddy (and Cloudflare) every request would
 * otherwise come from the same address and share one limit:
 *  - the client address comes from the proxy (`trust proxy`), or from `CF-Connecting-IP` when
 *    TRUST_CLOUDFLARE is on;
 *  - signed-in requests also count per user. The token is checked later by the auth guard; here
 *    its `sub` only picks the bucket, and together with the address so a forged token cannot use
 *    up someone else's limit.
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected override async getTracker(req: ThrottledRequest): Promise<string> {
    const cloudflare =
      process.env.TRUST_CLOUDFLARE === 'true' ? first(req.headers['cf-connecting-ip']) : undefined;
    const address = cloudflare ?? req.ip ?? 'unknown';
    const user = tokenSubject(first(req.headers.authorization));
    return user ? `${address}|${user}` : address;
  }
}
