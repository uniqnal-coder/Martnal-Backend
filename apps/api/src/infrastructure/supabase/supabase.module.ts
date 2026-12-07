import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Env } from '../../config/env';
import { IMAGE_STORE, type ImageStore } from '../../core/domain/image-store';
import { SupabaseImageStore } from './supabase-image.store';

/** Service-role client (bypasses RLS) or `null` when no Supabase project is configured yet. */
export const SUPABASE_ADMIN = Symbol('SUPABASE_ADMIN');
export type SupabaseAdmin = SupabaseClient | null;

@Global()
@Module({
  providers: [
    {
      provide: SUPABASE_ADMIN,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): SupabaseAdmin => {
        const url = config.get('SUPABASE_URL', { infer: true });
        const key = config.get('SUPABASE_SERVICE_ROLE_KEY', { infer: true });
        if (!url || !key) return null;
        return createClient(url, key, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
      },
    },
    {
      provide: IMAGE_STORE,
      inject: [SUPABASE_ADMIN, ConfigService],
      useFactory: (db: SupabaseAdmin, config: ConfigService<Env, true>): ImageStore =>
        new SupabaseImageStore(db, config.get('STORAGE_BUCKET', { infer: true })),
    },
  ],
  exports: [SUPABASE_ADMIN, IMAGE_STORE],
})
export class SupabaseModule {}
