import type { SupabaseClient } from '@supabase/supabase-js';
import { requireDb, unwrap, unwrapRows } from '../../../infrastructure/supabase/db';
import type { CartLineRecord, CartRepository } from '../domain/cart';

export class SupabaseCartRepository implements CartRepository {
  constructor(private readonly client: SupabaseClient | null) {}

  private get db(): SupabaseClient {
    return requireDb(this.client);
  }

  async lines(userId: string): Promise<CartLineRecord[]> {
    const rows = unwrapRows<{ product_id: string; quantity: number }>(
      await this.db
        .from('cart_items')
        .select('product_id, quantity')
        .eq('user_id', userId)
        .order('created_at'),
      'your cart',
    );
    return rows.map((r) => ({ productId: r.product_id, quantity: r.quantity }));
  }

  async setQuantity(userId: string, productId: string, quantity: number): Promise<void> {
    unwrap(
      await this.db
        .from('cart_items')
        .upsert(
          { user_id: userId, product_id: productId, quantity },
          { onConflict: 'user_id,product_id' },
        ),
      'updating your cart',
    );
  }

  async remove(userId: string, productId: string): Promise<void> {
    unwrap(
      await this.db.from('cart_items').delete().eq('user_id', userId).eq('product_id', productId),
    );
  }

  async clear(userId: string): Promise<void> {
    unwrap(await this.db.from('cart_items').delete().eq('user_id', userId));
  }
}
