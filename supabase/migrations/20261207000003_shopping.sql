-- MartNal · 0003 · addresses, wishlist, cart, orders, notifications
-- Orders are placed and moved only through the functions below, so stock, prices and the
-- tracking timeline always change together in one transaction.

-- ── Addresses ───────────────────────────────────────────────────────────────────────────
create table public.addresses (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  label          text not null default 'Home' check (char_length(label) between 1 and 40),
  recipient_name text not null check (char_length(recipient_name) between 1 and 120),
  phone          text not null check (char_length(phone) between 4 and 32),
  city           text not null check (char_length(city) between 1 and 80),
  area           text check (area is null or char_length(area) <= 120),
  street         text check (street is null or char_length(street) <= 200),
  details        text check (details is null or char_length(details) <= 300),
  postal_code    text check (postal_code is null or char_length(postal_code) <= 16),
  is_default     boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index addresses_user_idx on public.addresses (user_id, is_default desc, created_at desc);
create unique index addresses_one_default on public.addresses (user_id) where is_default;

create trigger addresses_set_updated_at
  before update on public.addresses
  for each row execute function public.set_updated_at();

-- ── Wishlist and cart ───────────────────────────────────────────────────────────────────
create table public.wishlist_items (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create index wishlist_user_idx on public.wishlist_items (user_id, created_at desc);

create table public.cart_items (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  quantity   integer not null check (quantity between 1 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create trigger cart_items_set_updated_at
  before update on public.cart_items
  for each row execute function public.set_updated_at();

-- ── Orders ──────────────────────────────────────────────────────────────────────────────
create type public.order_status as enum ('placed', 'processing', 'shipped', 'delivered', 'cancelled');
create type public.payment_method as enum ('cash_on_delivery', 'card');
create type public.payment_status as enum ('pending', 'paid', 'refunded');

create sequence public.order_number_seq;

create table public.orders (
  id                 uuid primary key default gen_random_uuid(),
  number             text not null unique,
  -- Kept (set null) when an account is deleted: the store still needs its sales history.
  user_id            uuid references public.profiles (id) on delete set null,
  status             public.order_status not null default 'placed',
  payment_method     public.payment_method not null,
  payment_status     public.payment_status not null default 'pending',
  subtotal           numeric(12, 2) not null check (subtotal >= 0),
  discount           numeric(12, 2) not null default 0 check (discount >= 0),
  shipping_fee       numeric(12, 2) not null check (shipping_fee >= 0),
  total              numeric(12, 2) not null check (total >= 0),
  currency           text not null default 'USD',
  item_count         integer not null check (item_count > 0),
  shipping_address   jsonb not null,
  customer_name      text not null,
  customer_email     text,
  customer_phone     text,
  notes              text check (notes is null or char_length(notes) <= 500),
  delivery_min_days  smallint not null,
  delivery_max_days  smallint not null,
  placed_at          timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index orders_user_idx on public.orders (user_id, placed_at desc);
create index orders_status_idx on public.orders (status, placed_at desc);
create index orders_placed_idx on public.orders (placed_at desc);

create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  name       text not null,
  sku        text not null,
  image_url  text,
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  quantity   integer not null check (quantity > 0),
  line_total numeric(12, 2) not null check (line_total >= 0)
);

create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);

create table public.order_events (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  status     public.order_status not null,
  note       text check (note is null or char_length(note) <= 500),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);

create index order_events_order_idx on public.order_events (order_id, created_at);

-- ── Notifications ───────────────────────────────────────────────────────────────────────
create type public.notification_type as enum ('order', 'promo', 'system');

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  type       public.notification_type not null,
  title      text not null check (char_length(title) between 1 and 120),
  body       text not null check (char_length(body) between 1 and 1000),
  data       jsonb not null default '{}',
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

-- ── place_order: the cart becomes an order in one transaction ───────────────────────────
-- Raises (SQLSTATE P0001 unless noted) with the message the API maps to an error:
--   address_not_found (P0002) · cart_empty · out_of_stock (DETAIL = product name)
create or replace function public.place_order(
  p_user uuid,
  p_address uuid,
  p_payment public.payment_method,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_address  public.addresses%rowtype;
  v_profile  public.profiles%rowtype;
  v_settings public.store_settings%rowtype;
  v_subtotal numeric(12, 2);
  v_items    integer;
  v_shipping numeric(12, 2);
  v_order    uuid;
  v_bad      text;
begin
  select * into v_address from public.addresses where id = p_address and user_id = p_user;
  if not found then
    raise exception 'address_not_found' using errcode = 'P0002';
  end if;
  select * into v_profile from public.profiles where id = p_user;

  -- Lock the products in the cart (in id order, so two checkouts cannot deadlock).
  perform 1
     from public.products p
     join public.cart_items c on c.product_id = p.id
    where c.user_id = p_user
    order by p.id
      for update of p;

  select coalesce(sum(p.price * c.quantity), 0), coalesce(sum(c.quantity), 0)
    into v_subtotal, v_items
    from public.cart_items c
    join public.products p on p.id = c.product_id
   where c.user_id = p_user;
  if v_items = 0 then
    raise exception 'cart_empty' using errcode = 'P0001';
  end if;

  select p.name into v_bad
    from public.cart_items c
    join public.products p on p.id = c.product_id
   where c.user_id = p_user and (not p.is_active or p.stock < c.quantity)
   limit 1;
  if v_bad is not null then
    raise exception 'out_of_stock' using errcode = 'P0001', detail = v_bad;
  end if;

  select * into v_settings from public.store_settings where id = 1;
  v_shipping := case
    when v_settings.free_shipping_threshold is not null
         and v_subtotal >= v_settings.free_shipping_threshold then 0
    else v_settings.shipping_fee
  end;

  insert into public.orders (
    number, user_id, payment_method, subtotal, shipping_fee, total, item_count,
    shipping_address, customer_name, customer_email, customer_phone, notes,
    delivery_min_days, delivery_max_days
  ) values (
    'MN' || to_char(now() at time zone 'Asia/Baghdad', 'YYMMDD') || '-'
      || lpad(nextval('public.order_number_seq')::text, 4, '0'),
    p_user, p_payment, v_subtotal, v_shipping, v_subtotal + v_shipping, v_items,
    jsonb_build_object(
      'label', v_address.label, 'recipientName', v_address.recipient_name,
      'phone', v_address.phone, 'city', v_address.city, 'area', v_address.area,
      'street', v_address.street, 'details', v_address.details,
      'postalCode', v_address.postal_code
    ),
    coalesce(nullif(v_profile.full_name, ''), v_address.recipient_name),
    v_profile.email,
    coalesce(v_profile.phone, v_address.phone),
    nullif(trim(p_notes), ''),
    v_settings.delivery_min_days, v_settings.delivery_max_days
  )
  returning id into v_order;

  insert into public.order_items (order_id, product_id, name, sku, image_url, unit_price, quantity, line_total)
  select v_order, p.id, p.name, p.sku, p.primary_image_url, p.price, c.quantity, p.price * c.quantity
    from public.cart_items c
    join public.products p on p.id = c.product_id
   where c.user_id = p_user
   order by c.created_at;

  update public.products p
     set stock = p.stock - c.quantity,
         sold_count = p.sold_count + c.quantity
    from public.cart_items c
   where c.user_id = p_user and c.product_id = p.id;

  insert into public.order_events (order_id, status, created_by) values (v_order, 'placed', p_user);
  delete from public.cart_items where user_id = p_user;
  return v_order;
end;
$$;

-- ── set_order_status: move an order along, returning stock on cancel ────────────────────
-- Raises: order_not_found (P0002) · invalid_transition · forbidden (P0001)
create or replace function public.set_order_status(
  p_order uuid,
  p_status public.order_status,
  p_actor uuid,
  p_note text default null,
  p_as_customer boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id = p_order for update;
  if not found then
    raise exception 'order_not_found' using errcode = 'P0002';
  end if;

  if p_as_customer then
    if v_order.user_id is distinct from p_actor then
      raise exception 'order_not_found' using errcode = 'P0002';
    end if;
    if not (v_order.status = 'placed' and p_status = 'cancelled') then
      raise exception 'invalid_transition' using errcode = 'P0001';
    end if;
  elsif not (
    (v_order.status = 'placed' and p_status in ('processing', 'cancelled')) or
    (v_order.status = 'processing' and p_status in ('shipped', 'cancelled')) or
    (v_order.status = 'shipped' and p_status in ('delivered', 'cancelled'))
  ) then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;

  if p_status = 'cancelled' then
    update public.products p
       set stock = p.stock + i.quantity,
           sold_count = greatest(p.sold_count - i.quantity, 0)
      from public.order_items i
     where i.order_id = p_order and i.product_id = p.id;
  end if;

  update public.orders
     set status = p_status,
         -- Cash on delivery is paid when the parcel is handed over.
         payment_status = case
           when p_status = 'delivered' and payment_method = 'cash_on_delivery' then 'paid'
           else payment_status
         end
   where id = p_order;

  insert into public.order_events (order_id, status, note, created_by)
  values (p_order, p_status, nullif(trim(p_note), ''), p_actor);
end;
$$;

-- True when the person received an order containing the product (may review it).
create or replace function public.has_purchased(p_user uuid, p_product uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.orders o
      join public.order_items i on i.order_id = o.id
     where o.user_id = p_user and o.status = 'delivered' and i.product_id = p_product
  );
$$;

-- Only the API (service role) runs these.
revoke execute on function public.place_order(uuid, uuid, public.payment_method, text) from public, anon, authenticated;
revoke execute on function public.set_order_status(uuid, public.order_status, uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.has_purchased(uuid, uuid) from public, anon, authenticated;
grant execute on function public.place_order(uuid, uuid, public.payment_method, text) to service_role;
grant execute on function public.set_order_status(uuid, public.order_status, uuid, text, boolean) to service_role;
grant execute on function public.has_purchased(uuid, uuid) to service_role;

-- ── Row-level security ──────────────────────────────────────────────────────────────────
alter table public.addresses enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;
alter table public.notifications enable row level security;

create policy "addresses: own" on public.addresses for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "addresses: staff read" on public.addresses for select
  using (public.current_role_at_least('staff'));

create policy "wishlist: own" on public.wishlist_items for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "cart: own" on public.cart_items for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "orders: own or staff" on public.orders for select
  using (user_id = auth.uid() or public.current_role_at_least('staff'));
create policy "order items: with order" on public.order_items for select
  using (exists (select 1 from public.orders o where o.id = order_id
                  and (o.user_id = auth.uid() or public.current_role_at_least('staff'))));
create policy "order events: with order" on public.order_events for select
  using (exists (select 1 from public.orders o where o.id = order_id
                  and (o.user_id = auth.uid() or public.current_role_at_least('staff'))));
-- Orders change only through place_order / set_order_status.
revoke insert, update, delete on public.orders, public.order_items, public.order_events from anon, authenticated;

create policy "notifications: read own" on public.notifications for select
  using (user_id = auth.uid());
create policy "notifications: mark own read" on public.notifications for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, delete on public.notifications from anon, authenticated;
revoke update on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
