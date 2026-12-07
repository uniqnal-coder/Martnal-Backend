-- MartNal · 0002 · catalog: categories, products, images, reviews, banners, store settings

create type public.category_icon as enum (
  'engine', 'brakes', 'filters', 'battery', 'lights', 'electrical', 'suspension', 'cooling',
  'belts', 'oils', 'tires', 'body', 'interior', 'exhaust', 'transmission', 'other'
);

-- ── Categories (two levels: Brake System → Disc, Pads, Calipers) ─────────────────────────
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  parent_id   uuid references public.categories (id) on delete restrict,
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name        text not null check (char_length(name) between 1 and 80),
  description text check (description is null or char_length(description) <= 500),
  icon        public.category_icon not null default 'other',
  image_url   text,
  image_path  text,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);

create index categories_parent_idx on public.categories (parent_id, sort_order);

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- Only two levels: a sub-category's parent must be top-level.
create or replace function public.check_category_depth()
returns trigger
language plpgsql
as $$
begin
  if new.parent_id is not null and exists (
    select 1 from public.categories where id = new.parent_id and parent_id is not null
  ) then
    raise exception 'category_too_deep' using errcode = 'P0001';
  end if;
  if new.parent_id is not null and exists (
    select 1 from public.categories where parent_id = new.id
  ) then
    raise exception 'category_has_children' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger categories_check_depth
  before insert or update of parent_id on public.categories
  for each row execute function public.check_category_depth();

-- ── Products ────────────────────────────────────────────────────────────────────────────
create table public.products (
  id                  uuid primary key default gen_random_uuid(),
  category_id         uuid not null references public.categories (id) on delete restrict,
  sku                 text not null unique check (char_length(sku) between 1 and 64),
  slug                text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 100),
  name                text not null check (char_length(name) between 1 and 160),
  brand               text check (brand is null or char_length(brand) <= 80),
  description         text not null default '' check (char_length(description) <= 5000),
  price               numeric(12, 2) not null check (price >= 0),
  compare_at_price    numeric(12, 2) check (compare_at_price is null or compare_at_price >= 0),
  stock               integer not null default 0 check (stock >= 0),
  low_stock_threshold integer not null default 5 check (low_stock_threshold >= 0),
  stock_state         text generated always as (
                        case when stock = 0 then 'out'
                             when stock <= low_stock_threshold then 'low'
                             else 'ok' end
                      ) stored,
  -- Discount in whole percent (0 when not on sale), for "special offers" filters and sorting.
  discount_percent    smallint generated always as (
                        case when compare_at_price is not null and compare_at_price > price and compare_at_price > 0
                             then round((compare_at_price - price) / compare_at_price * 100)::smallint
                             else 0 end
                      ) stored,
  features           text[] not null default '{}' check (cardinality(features) <= 12),
  compatible_with     text[] not null default '{}' check (cardinality(compatible_with) <= 50),
  is_active           boolean not null default true,
  is_featured         boolean not null default false,
  primary_image_url   text,
  rating_avg          numeric(2, 1) not null default 0,
  rating_count        integer not null default 0,
  sold_count          integer not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index products_category_idx on public.products (category_id) where is_active;
create index products_featured_idx on public.products (is_featured, created_at desc) where is_active;
create index products_created_idx on public.products (created_at desc);
create index products_sold_idx on public.products (sold_count desc);
create index products_price_idx on public.products (price);
create index products_stock_state_idx on public.products (stock_state);
create index products_discount_idx on public.products (discount_percent desc) where is_active and discount_percent > 0;

create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

create table public.product_images (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  url        text not null,
  path       text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index product_images_product_idx on public.product_images (product_id, sort_order);

-- products.primary_image_url mirrors the first image so lists need no join.
create or replace function public.refresh_primary_image()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target uuid := coalesce(new.product_id, old.product_id);
begin
  update public.products p
     set primary_image_url = (
       select i.url from public.product_images i
        where i.product_id = target
        order by i.sort_order, i.created_at
        limit 1)
   where p.id = target;
  return null;
end;
$$;

create trigger product_images_refresh_primary
  after insert or update or delete on public.product_images
  for each row execute function public.refresh_primary_image();

-- Active products per category (sub-categories are summed up by the API).
create view public.category_product_counts with (security_invoker = true) as
  select category_id, count(*)::int as product_count
    from public.products
   where is_active
   group by category_id;

-- ── Reviews ─────────────────────────────────────────────────────────────────────────────
create type public.review_status as enum ('published', 'hidden');

create table public.reviews (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  rating     smallint not null check (rating between 1 and 5),
  comment    text check (comment is null or char_length(comment) <= 2000),
  status     public.review_status not null default 'published',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, user_id)
);

create index reviews_product_idx on public.reviews (product_id, created_at desc) where status = 'published';
create index reviews_created_idx on public.reviews (created_at desc);

create trigger reviews_set_updated_at
  before update on public.reviews
  for each row execute function public.set_updated_at();

-- products.rating_avg / rating_count follow the published reviews.
create or replace function public.refresh_product_rating()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target uuid := coalesce(new.product_id, old.product_id);
begin
  update public.products p
     set rating_avg = coalesce((select round(avg(r.rating)::numeric, 1) from public.reviews r
                                 where r.product_id = target and r.status = 'published'), 0),
         rating_count = (select count(*) from public.reviews r
                          where r.product_id = target and r.status = 'published')
   where p.id = target;
  return null;
end;
$$;

create trigger reviews_refresh_rating
  after insert or update or delete on public.reviews
  for each row execute function public.refresh_product_rating();

-- ── Home banners ────────────────────────────────────────────────────────────────────────
create type public.banner_link_type as enum ('none', 'category', 'product', 'offers');

create table public.banners (
  id         uuid primary key default gen_random_uuid(),
  title      text not null check (char_length(title) between 1 and 80),
  highlight  text check (highlight is null or char_length(highlight) <= 80),
  subtitle   text check (subtitle is null or char_length(subtitle) <= 160),
  cta_label  text not null default 'Shop Now' check (char_length(cta_label) between 1 and 30),
  image_url  text,
  image_path text,
  link_type  public.banner_link_type not null default 'none',
  link_id    uuid,
  sort_order integer not null default 0,
  is_active  boolean not null default true,
  starts_at  timestamptz,
  ends_at    timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check ((link_type in ('category', 'product')) = (link_id is not null))
);

create trigger banners_set_updated_at
  before update on public.banners
  for each row execute function public.set_updated_at();

-- ── Store settings (one row) ────────────────────────────────────────────────────────────
create table public.store_settings (
  id                      smallint primary key default 1 check (id = 1),
  currency                text not null default 'USD' check (currency = 'USD'),
  shipping_fee            numeric(12, 2) not null default 10 check (shipping_fee >= 0),
  free_shipping_threshold numeric(12, 2) check (free_shipping_threshold is null or free_shipping_threshold >= 0),
  delivery_min_days       smallint not null default 2 check (delivery_min_days between 0 and 60),
  delivery_max_days       smallint not null default 3 check (delivery_max_days between 0 and 60),
  support_phone           text check (support_phone is null or char_length(support_phone) <= 32),
  support_email           text check (support_email is null or char_length(support_email) <= 320),
  updated_at              timestamptz not null default now(),
  check (delivery_max_days >= delivery_min_days)
);

insert into public.store_settings (id) values (1);

create trigger store_settings_set_updated_at
  before update on public.store_settings
  for each row execute function public.set_updated_at();

-- ── Row-level security ──────────────────────────────────────────────────────────────────
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.reviews enable row level security;
alter table public.banners enable row level security;
alter table public.store_settings enable row level security;

create policy "categories: read active or staff" on public.categories for select
  using (is_active or public.current_role_at_least('staff'));
create policy "categories: staff write" on public.categories for all
  using (public.current_role_at_least('staff')) with check (public.current_role_at_least('staff'));

create policy "products: read active or staff" on public.products for select
  using (is_active or public.current_role_at_least('staff'));
create policy "products: staff write" on public.products for all
  using (public.current_role_at_least('staff')) with check (public.current_role_at_least('staff'));

create policy "product images: read with product" on public.product_images for select
  using (exists (select 1 from public.products p where p.id = product_id
                  and (p.is_active or public.current_role_at_least('staff'))));
create policy "product images: staff write" on public.product_images for all
  using (public.current_role_at_least('staff')) with check (public.current_role_at_least('staff'));

create policy "reviews: read published, own or staff" on public.reviews for select
  using (status = 'published' or user_id = auth.uid() or public.current_role_at_least('staff'));
create policy "reviews: staff moderate" on public.reviews for update
  using (public.current_role_at_least('staff')) with check (public.current_role_at_least('staff'));
-- Customers write reviews through the API, which checks that they bought the product.
revoke insert, delete on public.reviews from anon, authenticated;

create policy "banners: read live or staff" on public.banners for select
  using ((is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()))
         or public.current_role_at_least('staff'));
create policy "banners: staff write" on public.banners for all
  using (public.current_role_at_least('staff')) with check (public.current_role_at_least('staff'));

create policy "settings: everyone reads" on public.store_settings for select using (true);
create policy "settings: admin writes" on public.store_settings for update
  using (public.current_role_at_least('admin')) with check (public.current_role_at_least('admin'));

-- Generated / derived columns are written by triggers only.
revoke insert, delete on public.store_settings from anon, authenticated;

-- ── Storage: public bucket for product, category and banner pictures ────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalog', 'catalog', true, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
