-- BAM Studio: day-pass door access
-- Roles live on profiles.role and auth app_metadata. Never authorize from user_metadata.

create extension if not exists pgcrypto;

create schema if not exists private;

revoke all on schema private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  role text not null default 'member' check (role in ('member', 'super_admin')),
  created_at timestamptz not null default now()
);

create table public.plans (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('day', 'month', 'year')),
  name text not null,
  price_vnd integer not null check (price_vnd > 0),
  duration_days integer not null check (duration_days > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan_id bigint not null references public.plans (id),
  amount_vnd integer not null check (amount_vnd > 0),
  transfer_code text not null unique,
  status text not null default 'pending' check (status in ('pending', 'paid', 'expired', 'cancelled')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  expires_at timestamptz not null default (now() + interval '30 minutes')
);

create table public.payments (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id),
  provider_txn_id text not null unique,
  amount_vnd integer not null check (amount_vnd > 0),
  raw_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.memberships (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan_id bigint references public.plans (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'paused', 'revoked')),
  source text not null default 'payment' check (source in ('payment', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table public.daily_codes (
  id bigint generated always as identity primary key,
  service_date date not null unique,
  passcode text not null,
  ttlock_pwd_id bigint,
  valid_from timestamptz not null,
  valid_to timestamptz not null,
  status text not null default 'active' check (status in ('active', 'replaced', 'deleted')),
  created_at timestamptz not null default now()
);

create table public.lock_codes (
  id bigint generated always as identity primary key,
  ttlock_pwd_id bigint,
  passcode text not null,
  name text,
  kind text not null default 'custom' check (kind in ('daily', 'custom', 'random')),
  valid_from timestamptz,
  valid_to timestamptz,
  status text not null default 'active' check (status in ('active', 'deleted')),
  is_today_code boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.code_views (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  service_date date not null,
  viewed_at timestamptz not null default now()
);

create table public.admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id),
  action text not null,
  target_table text not null,
  target_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

create index orders_user_id_idx on public.orders (user_id);
create index orders_status_idx on public.orders (status);
create index memberships_user_id_idx on public.memberships (user_id);
create index memberships_window_idx on public.memberships (starts_at, ends_at);
create index code_views_user_id_idx on public.code_views (user_id);
create index lock_codes_status_idx on public.lock_codes (status);
create index admin_audit_created_at_idx on public.admin_audit (created_at desc);

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'super_admin'
  );
$$;

revoke all on function private.is_super_admin() from public, anon, authenticated, service_role;
grant execute on function private.is_super_admin() to authenticated;

create or replace function private.sync_role_to_app_metadata()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update auth.users
  set raw_app_meta_data =
    coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', new.role)
  where id = new.id;
  return new;
end;
$$;

create trigger profiles_sync_role
after insert or update of role on public.profiles
for each row
execute function private.sync_role_to_app_metadata();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, role)
  values (new.id, new.email, 'member');
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row
execute function private.handle_new_user();

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger plans_touch_updated_at
before update on public.plans
for each row
execute function private.touch_updated_at();

create trigger memberships_touch_updated_at
before update on public.memberships
for each row
execute function private.touch_updated_at();

create trigger lock_codes_touch_updated_at
before update on public.lock_codes
for each row
execute function private.touch_updated_at();

create or replace function private.audit_admin_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select private.is_super_admin()) then
    insert into public.admin_audit (actor_id, action, target_table, target_id, before, after)
    values (
      (select auth.uid()),
      tg_op,
      tg_table_name,
      coalesce(new.id, old.id)::text,
      case when tg_op = 'INSERT' then null else to_jsonb(old) end,
      case when tg_op = 'DELETE' then null else to_jsonb(new) end
    );
  end if;
  return coalesce(new, old);
end;
$$;

create trigger plans_audit
after insert or update or delete on public.plans
for each row
execute function private.audit_admin_write();

create trigger memberships_audit
after insert or update or delete on public.memberships
for each row
execute function private.audit_admin_write();

alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.orders enable row level security;
alter table public.payments enable row level security;
alter table public.memberships enable row level security;
alter table public.daily_codes enable row level security;
alter table public.lock_codes enable row level security;
alter table public.code_views enable row level security;
alter table public.admin_audit enable row level security;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.plans from anon, authenticated;
revoke all on table public.orders from anon, authenticated;
revoke all on table public.payments from anon, authenticated;
revoke all on table public.memberships from anon, authenticated;
revoke all on table public.daily_codes from anon, authenticated;
revoke all on table public.lock_codes from anon, authenticated;
revoke all on table public.code_views from anon, authenticated;
revoke all on table public.admin_audit from anon, authenticated;

grant select on table public.plans to anon, authenticated;
grant insert, update, delete on table public.plans to authenticated;

grant select on table public.profiles to authenticated;
grant update on table public.profiles to authenticated;

grant select on table public.orders to authenticated;
grant select on table public.memberships to authenticated;
grant insert, update, delete on table public.memberships to authenticated;
grant select on table public.payments to authenticated;
grant select on table public.daily_codes to authenticated;
grant select on table public.lock_codes to authenticated;
grant select on table public.code_views to authenticated;
grant select on table public.admin_audit to authenticated;

create policy plans_public_read_active
on public.plans
for select
to anon, authenticated
using (active = true or (select private.is_super_admin()));

create policy plans_super_admin_insert
on public.plans
for insert
to authenticated
with check ((select private.is_super_admin()));

create policy plans_super_admin_update
on public.plans
for update
to authenticated
using ((select private.is_super_admin()))
with check ((select private.is_super_admin()));

create policy plans_super_admin_delete
on public.plans
for delete
to authenticated
using ((select private.is_super_admin()));

create policy profiles_select_own_or_admin
on public.profiles
for select
to authenticated
using (
  id = (select auth.uid())
  or (select private.is_super_admin())
);

create policy profiles_super_admin_update
on public.profiles
for update
to authenticated
using ((select private.is_super_admin()))
with check ((select private.is_super_admin()));

create policy orders_select_own_or_admin
on public.orders
for select
to authenticated
using (
  user_id = (select auth.uid())
  or (select private.is_super_admin())
);

create policy memberships_select_own_or_admin
on public.memberships
for select
to authenticated
using (
  user_id = (select auth.uid())
  or (select private.is_super_admin())
);

create policy memberships_super_admin_insert
on public.memberships
for insert
to authenticated
with check ((select private.is_super_admin()));

create policy memberships_super_admin_update
on public.memberships
for update
to authenticated
using ((select private.is_super_admin()))
with check ((select private.is_super_admin()));

create policy memberships_super_admin_delete
on public.memberships
for delete
to authenticated
using ((select private.is_super_admin()));

create policy payments_super_admin_select
on public.payments
for select
to authenticated
using ((select private.is_super_admin()));

create policy daily_codes_super_admin_select
on public.daily_codes
for select
to authenticated
using ((select private.is_super_admin()));

create policy lock_codes_super_admin_select
on public.lock_codes
for select
to authenticated
using ((select private.is_super_admin()));

create policy code_views_select_own_or_admin
on public.code_views
for select
to authenticated
using (
  user_id = (select auth.uid())
  or (select private.is_super_admin())
);

create policy admin_audit_super_admin_select
on public.admin_audit
for select
to authenticated
using ((select private.is_super_admin()));

insert into public.plans (kind, name, price_vnd, duration_days, active)
values
  ('day', 'Day pass', 50000, 1, true),
  ('month', 'Month pass', 400000, 30, true),
  ('year', 'Year pass', 3000000, 365, true);

-- Promote the first operator after they sign up:
-- update public.profiles set role = 'super_admin' where email = 'you@example.com';
