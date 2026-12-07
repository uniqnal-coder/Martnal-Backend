import { z } from 'zod';

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined));

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    /** Comma-separated origins allowed to call the API from a browser (the admin dashboard). */
    CORS_ORIGINS: z.string().default('http://localhost:5173'),

    // Optional in development so the API can start before a Supabase project exists.
    SUPABASE_URL: optionalString.pipe(z.url().optional()),
    SUPABASE_SERVICE_ROLE_KEY: optionalString,
    // Only needed for projects still on legacy HS256 JWT secrets; new projects use JWKS.
    SUPABASE_JWT_SECRET: optionalString,
    /** Storage bucket for product, category and banner pictures (public). */
    STORAGE_BUCKET: z.string().min(1).default('catalog'),

    /** Behind Cloudflare: rate limits use its CF-Connecting-IP header for the client address. */
    TRUST_CLOUDFLARE: z.enum(['true', 'false']).default('false'),
    /** Bearer token for /api/v1/metrics (Prometheus); without it the endpoint is off. */
    METRICS_TOKEN: optionalString.pipe(z.string().min(16).optional()),
    /** Access log lines: one JSON object per request (production) or short text. */
    LOG_FORMAT: optionalString.pipe(z.enum(['json', 'text', 'off']).optional()),
  })
  .superRefine((env, ctx) => {
    if (env.SUPABASE_URL && !env.SUPABASE_SERVICE_ROLE_KEY) {
      ctx.addIssue({
        code: 'custom',
        path: ['SUPABASE_SERVICE_ROLE_KEY'],
        message: 'is required when SUPABASE_URL is set',
      });
    }
    if (env.NODE_ENV === 'production' && !env.SUPABASE_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['SUPABASE_URL'],
        message: 'is required in production',
      });
    }
    if (
      env.NODE_ENV === 'production' &&
      env.CORS_ORIGINS.split(',').some((o) => o.trim() === '*')
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGINS'],
        message: 'cannot be * in production',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Used by ConfigModule: fails fast at boot with a readable list of bad variables. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${issues}`);
  }
  return result.data;
}
