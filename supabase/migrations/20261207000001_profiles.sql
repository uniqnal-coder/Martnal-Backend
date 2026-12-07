-- MartNal · 0001 · helpers, profiles and roles
-- One profile per account, created on sign-up. The API uses the service-role key and always
-- filters by the signed-in user; row-level security is the second line of defence for anyone
-- who reaches the database with a publishable key.

-- Keeps updated_at current on every UPDATE.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create type public.app_role as enum ('customer', 'staff', 'admin', 'super_admin');
create type public.membership as enum ('standard', 'premium');

create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  role            public.app_role not null default 'customer',
  full_name       text not null default '' check (char_length(full_name) <= 120),
  email           text check (email is null or char_length(email) <= 320),
  phone           text check (phone is null or char_length(phone) <= 32),
  avatar_url      text,
  membership      public.membership not null default 'standard',
  suspended_until timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index profiles_role_idx on public.profiles (role);
create index profiles_created_at_idx on public.profiles (created_at desc);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Role of the signed-in user (security definer: usable from RLS policies without recursion).
create or replace function public.current_role_at_least(required public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select role >= required from public.profiles where id = auth.uid()),
    false
  );
$$;

-- Sign-up: create the profile. The app sends `full_name` (and maybe `phone`) as metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, phone)
  values (
    new.id,
    left(
      coalesce(
        nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
        nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
        split_part(coalesce(new.email, ''), '@', 1)
      ),
      120
    ),
    new.email,
    left(nullif(trim(new.raw_user_meta_data ->> 'phone'), ''), 32)
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep the copied email in step (admins search customers by email).
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

alter table public.profiles enable row level security;

create policy "profiles: read own or staff"
  on public.profiles for select
  using (id = auth.uid() or public.current_role_at_least('staff'));

create policy "profiles: update own"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- People may change their name, phone and photo only; role, membership and suspension are
-- changed by the API (service role).
revoke update on public.profiles from anon, authenticated;
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;
revoke insert, delete on public.profiles from anon, authenticated;
