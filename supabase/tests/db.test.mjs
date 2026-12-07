// Applies every migration + seed to an in-memory Postgres (PGlite) with minimal Supabase stubs,
// then checks triggers, row-level security and the order functions.
// Run: pnpm test:db   (no Docker or Supabase needed)
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const db = new PGlite();

// ── Minimal Supabase stubs ──
await db.exec(`
  create schema extensions; create schema auth; create schema storage;
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant usage on schema public, extensions, auth, storage to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
`);

for (const f of readdirSync(`${ROOT}/migrations`).sort()) {
  try {
    await db.exec(readFileSync(`${ROOT}/migrations/${f}`, 'utf8'));
    console.log('✓ migration', f);
  } catch (e) {
    console.error('✗ migration', f, e.message);
    process.exit(1);
  }
}
await db.exec(readFileSync(`${ROOT}/seed.sql`, 'utf8'));
console.log('✓ seed.sql');

let pass = 0;
let fail = 0;
const check = async (name, fn) => {
  try {
    await fn();
    console.log('  ✓', name);
    pass++;
  } catch (e) {
    console.log('  ✗', name, '→', e.message);
    fail++;
  }
};
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const as = async (role, uid, sql, params) => {
  await db.exec(`reset role; set request.jwt.claim.sub = '${uid ?? ''}'; set role ${role};`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('reset role;');
  }
};
const expectError = async (promise, re) => {
  try {
    await promise;
  } catch (e) {
    if (re.test(e.message)) return;
    throw new Error('wrong error: ' + e.message);
  }
  throw new Error('expected an error but none was thrown');
};
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const signUp = async (email, meta = {}) =>
  (await one(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, meta])).id;
const product = (slug) => one(`select * from public.products where slug = $1`, [slug]);
const addAddress = async (user) =>
  (await one(
    `insert into public.addresses (user_id, recipient_name, phone, city, area, is_default)
     values ($1, 'Ahmad Ali', '07501234567', 'Erbil', '44001', true) returning id`,
    [user],
  )).id;
const addToCart = (user, slug, qty) =>
  db.query(
    `insert into public.cart_items (user_id, product_id, quantity)
     values ($1, (select id from public.products where slug = $2), $3)`,
    [user, slug, qty],
  );
const placeOrder = async (user, address) =>
  (await one(`select public.place_order($1, $2, 'cash_on_delivery', 'Call first') as id`, [user, address])).id;

console.log('\nProfiles');
const ahmad = await signUp('ahmad@martnal.com', { full_name: 'Ahmad Ali', phone: '0750 123 4567' });
const sara = await signUp('sara@test.dev');
const staff = await signUp('staff@martnal.com', { full_name: 'Store Staff' });
await db.query(`update public.profiles set role = 'staff' where id = $1`, [staff]);

await check('sign-up creates a customer profile with name, email and phone', async () => {
  const p = await one(`select * from public.profiles where id = $1`, [ahmad]);
  assert(p.role === 'customer' && p.full_name === 'Ahmad Ali', JSON.stringify(p));
  assert(p.email === 'ahmad@martnal.com' && p.phone === '0750 123 4567', 'email/phone not copied');
  assert((await one(`select full_name from public.profiles where id = $1`, [sara])).full_name === 'sara', 'email prefix');
});
await check('customers read only their own profile; staff read all', async () => {
  assert((await as('authenticated', ahmad, `select id from public.profiles`)).rows.length === 1, 'customer saw others');
  assert((await as('authenticated', staff, `select id from public.profiles`)).rows.length === 3, 'staff missed some');
  assert((await as('anon', null, `select id from public.profiles`)).rows.length === 0, 'anon saw profiles');
});
await check('customers change their name but not their role or membership', async () => {
  await as('authenticated', ahmad, `update public.profiles set full_name = 'Ahmad A.' where id = '${ahmad}'`);
  await expectError(
    as('authenticated', ahmad, `update public.profiles set role = 'admin' where id = '${ahmad}'`),
    /permission denied/,
  );
  await expectError(
    as('authenticated', ahmad, `update public.profiles set membership = 'premium' where id = '${ahmad}'`),
    /permission denied/,
  );
});

console.log('\nCatalog');
await check('seed has categories with brake sub-categories and products', async () => {
  const subs = await db.query(
    `select c.name from public.categories c join public.categories p on p.id = c.parent_id where p.slug = 'brake-system' order by c.sort_order`,
  );
  assert(subs.rows.map((r) => r.name).join(',') === 'Disc,Pads,Calipers,Hoses', 'sub-categories');
  assert((await one(`select count(*)::int n from public.products`)).n === 13, 'product count');
});
await check('categories cannot be nested three levels deep', async () => {
  await expectError(
    db.query(
      `insert into public.categories (slug, name, parent_id) values ('too-deep', 'Too deep', (select id from public.categories where slug = 'brake-pads'))`,
    ),
    /category_too_deep/,
  );
});
await check('stock_state follows stock and the low-stock threshold', async () => {
  assert((await product('alternator')).stock_state === 'low', 'alternator 4 ≤ 5 should be low');
  assert((await product('brake-pads-set')).stock_state === 'ok', 'pads ok');
  assert((await product('brake-disc-front')).discount_percent === 20, 'disc 20% off');
  assert((await product('brake-caliper')).discount_percent === 0, 'caliper not on sale');
});
await check('visitors see active products only', async () => {
  await db.query(`update public.products set is_active = false where slug = 'radiator'`);
  const { rows } = await as('anon', null, `select slug from public.products`);
  assert(rows.length === 12 && !rows.some((r) => r.slug === 'radiator'), `saw ${rows.length}`);
  const staffRows = await as('authenticated', staff, `select slug from public.products`);
  assert(staffRows.rows.length === 13, 'staff should see inactive products');
  await db.query(`update public.products set is_active = true where slug = 'radiator'`);
});
await check('visitors cannot write products', async () => {
  await expectError(
    as('authenticated', ahmad, `insert into public.products (category_id, sku, slug, name, price) select id, 'X', 'x', 'X', 1 from public.categories limit 1`),
    /row-level security/,
  );
});
await check('first image becomes the product picture', async () => {
  const disc = await product('brake-disc-front');
  await db.query(
    `insert into public.product_images (product_id, url, path, sort_order) values ($1, 'https://cdn/b.webp', 'b', 2), ($1, 'https://cdn/a.webp', 'a', 1)`,
    [disc.id],
  );
  assert((await product('brake-disc-front')).primary_image_url === 'https://cdn/a.webp', 'primary image');
  await db.query(`delete from public.product_images where path = 'a'`);
  assert((await product('brake-disc-front')).primary_image_url === 'https://cdn/b.webp', 'after delete');
});
await check('category product counts', async () => {
  const pads = await one(
    `select product_count from public.category_product_counts where category_id = (select id from public.categories where slug = 'brake-pads')`,
  );
  assert(pads.product_count === 1, 'pads count');
});
await check('live banners only for visitors', async () => {
  await db.query(`insert into public.banners (title, cta_label, is_active) values ('Hidden', 'Go', false)`);
  await db.query(`insert into public.banners (title, cta_label, ends_at) values ('Expired', 'Go', now() - interval '1 day')`);
  const { rows } = await as('anon', null, `select title from public.banners`);
  assert(rows.length === 2, `saw ${rows.length}`);
});

console.log('\nOrders');
const address = await addAddress(ahmad);
await check('an empty cart cannot be ordered', async () => {
  await expectError(placeOrder(ahmad, address), /cart_empty/);
});
await check("someone else's address is refused", async () => {
  await addToCart(sara, 'oil-filter', 1);
  await expectError(placeOrder(sara, address), /address_not_found/);
  await db.query(`delete from public.cart_items where user_id = $1`, [sara]);
});
let orderId;
await check('placing an order snapshots prices, takes stock and empties the cart', async () => {
  const before = await product('brake-disc-front');
  await addToCart(ahmad, 'brake-disc-front', 1);
  await addToCart(ahmad, 'brake-pads-set', 1);
  await addToCart(ahmad, 'car-battery-12v-70ah', 1);
  orderId = await placeOrder(ahmad, address);
  const order = await one(`select * from public.orders where id = $1`, [orderId]);
  assert(Number(order.subtotal) === 249.97, `subtotal ${order.subtotal}`);
  assert(Number(order.shipping_fee) === 10 && Number(order.total) === 259.97, `total ${order.total}`);
  assert(order.item_count === 3 && order.status === 'placed' && order.payment_status === 'pending', 'state');
  assert(/^MN\d{6}-\d{4}$/.test(order.number), `number ${order.number}`);
  assert(order.shipping_address.city === 'Erbil' && order.customer_name === 'Ahmad A.', 'snapshot');
  assert((await product('brake-disc-front')).stock === before.stock - 1, 'stock');
  assert((await product('brake-disc-front')).sold_count === before.sold_count + 1, 'sold count');
  assert((await one(`select count(*)::int n from public.cart_items where user_id = $1`, [ahmad])).n === 0, 'cart');
  assert((await one(`select count(*)::int n from public.order_items where order_id = $1`, [orderId])).n === 3, 'items');
  const ev = await db.query(`select status from public.order_events where order_id = $1`, [orderId]);
  assert(ev.rows.length === 1 && ev.rows[0].status === 'placed', 'event');
});
await check('orders over the threshold ship free', async () => {
  await addToCart(ahmad, 'led-headlight', 3);
  const id = await placeOrder(ahmad, address);
  const order = await one(`select * from public.orders where id = $1`, [id]);
  assert(Number(order.shipping_fee) === 0 && Number(order.total) === 569.97, `total ${order.total}`);
});
await check('ordering more than the stock is refused and nothing changes', async () => {
  const before = await product('alternator');
  await addToCart(ahmad, 'alternator', 5);
  await expectError(placeOrder(ahmad, address), /out_of_stock/);
  assert((await product('alternator')).stock === before.stock, 'stock changed');
  assert((await one(`select count(*)::int n from public.cart_items where user_id = $1`, [ahmad])).n === 1, 'cart cleared');
  await db.query(`delete from public.cart_items where user_id = $1`, [ahmad]);
});
await check('customers see their own orders only and cannot write them', async () => {
  assert((await as('authenticated', ahmad, `select id from public.orders`)).rows.length === 2, 'own');
  assert((await as('authenticated', sara, `select id from public.orders`)).rows.length === 0, 'other');
  assert((await as('authenticated', sara, `select id from public.order_items`)).rows.length === 0, 'other items');
  assert((await as('authenticated', staff, `select id from public.orders`)).rows.length === 2, 'staff');
  await expectError(
    as('authenticated', ahmad, `update public.orders set total = 0 where id = '${orderId}'`),
    /permission denied/,
  );
});
await check('only the service role can call the order functions', async () => {
  await expectError(
    as('authenticated', ahmad, `select public.place_order('${ahmad}', '${address}', 'cash_on_delivery')`),
    /permission denied/,
  );
  await expectError(
    as('authenticated', staff, `select public.set_order_status('${orderId}', 'delivered', '${staff}')`),
    /permission denied/,
  );
  await expectError(as('anon', null, `select public.admin_dashboard(30)`), /permission denied/);
});
await check('status moves one step at a time', async () => {
  await expectError(
    db.query(`select public.set_order_status($1, 'delivered', $2, null)`, [orderId, staff]),
    /invalid_transition/,
  );
  await db.query(`select public.set_order_status($1, 'processing', $2, 'Packed')`, [orderId, staff]);
  await db.query(`select public.set_order_status($1, 'shipped', $2, null)`, [orderId, staff]);
});
await check('customers cannot cancel once the store is working on it', async () => {
  await expectError(
    db.query(`select public.set_order_status($1, 'cancelled', $2, null, true)`, [orderId, ahmad]),
    /invalid_transition/,
  );
});
await check('delivering a cash order marks it paid; the buyer may then review', async () => {
  const disc = await product('brake-disc-front');
  assert((await one(`select public.has_purchased($1, $2) as ok`, [ahmad, disc.id])).ok === false, 'before');
  await db.query(`select public.set_order_status($1, 'delivered', $2, null)`, [orderId, staff]);
  const order = await one(`select status, payment_status from public.orders where id = $1`, [orderId]);
  assert(order.status === 'delivered' && order.payment_status === 'paid', JSON.stringify(order));
  const ev = await db.query(`select status from public.order_events where order_id = $1 order by created_at`, [orderId]);
  assert(ev.rows.map((r) => r.status).join(',') === 'placed,processing,shipped,delivered', 'timeline');
  assert((await one(`select public.has_purchased($1, $2) as ok`, [ahmad, disc.id])).ok === true, 'after');
});
await check('a customer cancelling a placed order returns the stock', async () => {
  const before = await product('oil-filter');
  await addToCart(ahmad, 'oil-filter', 2);
  const id = await placeOrder(ahmad, address);
  assert((await product('oil-filter')).stock === before.stock - 2, 'taken');
  await expectError(
    db.query(`select public.set_order_status($1, 'cancelled', $2, null, true)`, [id, sara]),
    /order_not_found/,
  );
  await db.query(`select public.set_order_status($1, 'cancelled', $2, 'Changed my mind', true)`, [id, ahmad]);
  assert((await product('oil-filter')).stock === before.stock, 'returned');
  assert((await product('oil-filter')).sold_count === before.sold_count, 'sold count returned');
});

console.log('\nReviews, notifications, reports');
await check('published reviews set the product rating', async () => {
  const disc = await product('brake-disc-front');
  await db.query(`insert into public.reviews (product_id, user_id, rating, comment) values ($1, $2, 5, 'Great')`, [disc.id, ahmad]);
  await db.query(`insert into public.reviews (product_id, user_id, rating) values ($1, $2, 4)`, [disc.id, sara]);
  let p = await product('brake-disc-front');
  assert(Number(p.rating_avg) === 4.5 && p.rating_count === 2, `rating ${p.rating_avg}/${p.rating_count}`);
  await db.query(`update public.reviews set status = 'hidden' where user_id = $1`, [sara]);
  p = await product('brake-disc-front');
  assert(Number(p.rating_avg) === 5 && p.rating_count === 1, 'hidden review still counted');
  const visible = await as('anon', null, `select id from public.reviews`);
  assert(visible.rows.length === 1, 'hidden review visible');
});
await check('customers cannot write reviews directly', async () => {
  const pads = await product('brake-pads-set');
  await expectError(
    as('authenticated', sara, `insert into public.reviews (product_id, user_id, rating) values ('${pads.id}', '${sara}', 1)`),
    /permission denied/,
  );
});
await check('broadcast reaches every customer; each reads only their own', async () => {
  const sent = (await one(`select public.broadcast_notification('Weekend sale', '20% off brakes') as n`)).n;
  assert(sent === 2, `sent ${sent}`);
  assert((await as('authenticated', ahmad, `select id from public.notifications`)).rows.length === 1, 'own');
  await as('authenticated', ahmad, `update public.notifications set read_at = now()`);
  await expectError(
    as('authenticated', ahmad, `update public.notifications set title = 'x'`),
    /permission denied/,
  );
});
await check('dashboard numbers', async () => {
  const d = (await one(`select public.admin_dashboard(30) as d`)).d;
  assert(d.orders === 2 && Number(d.revenue) === 829.94, `orders ${d.orders} revenue ${d.revenue}`);
  assert(d.revenueByDay.length === 30, `days ${d.revenueByDay.length}`);
  assert(d.ordersByStatus.cancelled === 1 && d.ordersByStatus.delivered === 1, JSON.stringify(d.ordersByStatus));
  assert(d.customers === 2 && d.topProducts[0].name === 'LED Headlight', JSON.stringify(d.topProducts[0]));
});
await check('customer stats are for the service role only', async () => {
  const row = await one(`select order_count, total_spent from public.admin_customers where id = $1`, [ahmad]);
  assert(row.order_count === 2 && Number(row.total_spent) === 829.94, JSON.stringify(row));
  await expectError(as('authenticated', staff, `select * from public.admin_customers`), /permission denied/);
});
await check('deleting an account keeps its orders, anonymised', async () => {
  await db.query(`delete from auth.users where id = $1`, [ahmad]);
  const n = (await one(`select count(*)::int n from public.orders where user_id is null`)).n;
  assert(n === 3, `orders kept: ${n}`);
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
