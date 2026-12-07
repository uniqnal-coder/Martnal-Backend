/** Imported first by app.e2e.spec.ts: ConfigModule reads process.env when AppModule loads. */
export const E2E_ISSUER = 'https://project.supabase.co/auth/v1';
export const E2E_SECRET = 'e2e-secret-that-is-at-least-32-characters!!';

Object.assign(process.env, {
  NODE_ENV: 'test',
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role',
  SUPABASE_JWT_SECRET: E2E_SECRET,
});
