-- MartNal · 0004 · admin reporting: dashboard numbers, customer stats, broadcasts
-- Days are counted in the store's time zone (Erbil, Asia/Baghdad).

create or replace function public.admin_dashboard(p_days integer)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with bounds as (
    select ((date_trunc('day', now() at time zone 'Asia/Baghdad') - make_interval(days => p_days - 1))
              at time zone 'Asia/Baghdad') as since
  ),
  b as (
    select since, since - make_interval(days => p_days) as prev_since from bounds
  ),
  cur as (
    select coalesce(sum(o.total), 0) as revenue, count(*)::int as orders
      from public.orders o, b
     where o.placed_at >= b.since and o.status <> 'cancelled'
  ),
  prev as (
    select coalesce(sum(o.total), 0) as revenue, count(*)::int as orders
      from public.orders o, b
     where o.placed_at >= b.prev_since and o.placed_at < b.since and o.status <> 'cancelled'
  ),
  days as (
    select generate_series(
             (date_trunc('day', now() at time zone 'Asia/Baghdad') - make_interval(days => p_days - 1))::date,
             (now() at time zone 'Asia/Baghdad')::date,
             interval '1 day'
           )::date as day
  ),
  daily as (
    select (o.placed_at at time zone 'Asia/Baghdad')::date as day,
           sum(o.total) as revenue, count(*)::int as orders
      from public.orders o, b
     where o.placed_at >= b.since and o.status <> 'cancelled'
     group by 1
  ),
  by_status as (
    select o.status, count(*)::int as n
      from public.orders o, b
     where o.placed_at >= b.since
     group by o.status
  ),
  top as (
    select i.product_id as "productId", max(i.name) as name, max(p.primary_image_url) as "imageUrl",
           sum(i.quantity)::int as quantity, sum(i.line_total) as revenue
      from public.order_items i
      join public.orders o on o.id = i.order_id
      left join public.products p on p.id = i.product_id, b
     where o.placed_at >= b.since and o.status <> 'cancelled'
     group by i.product_id
     order by revenue desc
     limit 5
  )
  select jsonb_build_object(
    'revenue', cur.revenue,
    'orders', cur.orders,
    'previousRevenue', prev.revenue,
    'previousOrders', prev.orders,
    'customers', (select count(*)::int from public.profiles where role = 'customer'),
    'pendingOrders', (select count(*)::int from public.orders where status in ('placed', 'processing')),
    'lowStockProducts', (select count(*)::int from public.products where is_active and stock_state <> 'ok'),
    'revenueByDay', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'date', to_char(d.day, 'YYYY-MM-DD'),
               'revenue', coalesce(x.revenue, 0),
               'orders', coalesce(x.orders, 0)) order by d.day), '[]'::jsonb)
        from days d left join daily x on x.day = d.day
    ),
    'ordersByStatus', (
      select jsonb_object_agg(s::text, coalesce(t.n, 0))
        from unnest(enum_range(null::public.order_status)) as s
        left join by_status t on t.status = s
    ),
    'topProducts', (select coalesce(jsonb_agg(to_jsonb(top) order by top.revenue desc), '[]'::jsonb) from top)
  )
  from cur, prev;
$$;

-- Profiles with what they bought (cancelled orders do not count).
create view public.admin_customers with (security_invoker = true) as
  select p.*,
         coalesce(s.order_count, 0) as order_count,
         coalesce(s.total_spent, 0) as total_spent,
         s.last_order_at
    from public.profiles p
    left join lateral (
      select count(*)::int as order_count, sum(o.total) as total_spent, max(o.placed_at) as last_order_at
        from public.orders o
       where o.user_id = p.id and o.status <> 'cancelled'
    ) s on true;

-- A promo notification to every customer; returns how many were sent.
create or replace function public.broadcast_notification(p_title text, p_body text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  insert into public.notifications (user_id, type, title, body)
  select id, 'promo', p_title, p_body from public.profiles where role = 'customer';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on public.admin_customers from anon, authenticated;
revoke execute on function public.admin_dashboard(integer) from public, anon, authenticated;
revoke execute on function public.broadcast_notification(text, text) from public, anon, authenticated;
grant execute on function public.admin_dashboard(integer) to service_role;
grant execute on function public.broadcast_notification(text, text) to service_role;
