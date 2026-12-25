-- Anon and authenticated must be able to read active plans.
-- The original policy called private.is_super_admin() for every reader, including anon.

grant usage on schema private to authenticated;

drop policy if exists plans_public_read_active on public.plans;

create policy plans_anon_read_active
on public.plans
for select
to anon
using (active = true);

create policy plans_authenticated_read
on public.plans
for select
to authenticated
using (active = true or (select private.is_super_admin()));
