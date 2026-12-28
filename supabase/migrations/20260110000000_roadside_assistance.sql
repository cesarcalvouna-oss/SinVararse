begin;

alter table public.service_requests
  add column if not exists towing_recommended boolean not null default false,
  add column if not exists wheels text check (wheels in ('free','blocked','unknown')),
  add column if not exists needs_crane boolean generated always as (
    service_type = 'grua' and (vehicle_type in ('camioneta','camion') or wheels is distinct from 'free')
  ) stored;
grant insert (wheels), update (towing_recommended) on public.service_requests to authenticated;

-- Preserve history without accepting new passenger or generic transport requests.
drop policy if exists roadside_only on public.service_requests;
create policy roadside_only on public.service_requests as restrictive for insert to authenticated
  with check (service_type in ('grua','mecanico') and (service_type = 'grua' or wheels is null));

create or replace function sinvararse_private.guard_recommendation()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if not (new.towing_recommended and old.service_type = 'mecanico' and
    old.status = 'arrived' and new.status = 'completed' and old.provider_id is not distinct from auth.uid()
    and old.provider_id is not null) then
    raise insufficient_privilege;
  end if;
  return new;
end;
$$;
revoke all on function sinvararse_private.guard_recommendation() from public, anon, authenticated;
create or replace trigger guard_recommendation before update of towing_recommended on public.service_requests
  for each row when (old.towing_recommended is distinct from new.towing_recommended)
  execute function sinvararse_private.guard_recommendation();

-- Tie the additional qualification to this exact invitation, including after a reissue.
alter table sinvararse_private.provider_invitations add column if not exists crane_approval bytea;
do $$
begin
  if not exists (select from pg_constraint where conname = 'roadside_invitation'
    and conrelid = 'sinvararse_private.provider_invitations'::regclass) then
    alter table sinvararse_private.provider_invitations add constraint roadside_invitation
      check (not ('traslado' = any(services))) not valid;
  end if;
end;
$$;

create or replace function public.admin_issue_crane_invitation(
  candidate_id uuid, candidate_email text, services public.service_type[], vehicles public.vehicle_type[],
  interview_passed boolean, practical_test_passed boolean
) returns text language plpgsql security definer set search_path = ''
as $$
declare code text;
begin
  if not public.is_invitation_admin() or not coalesce('grua' = any(services),false) then
    raise insufficient_privilege;
  end if;
  code := public.admin_issue_invitation(candidate_id,candidate_email,services,vehicles,
    interview_passed,practical_test_passed);
  update sinvararse_private.provider_invitations set crane_approval = code_hash
    where user_id = candidate_id and code_hash = sha256(convert_to(code,'UTF8'));
  if not found then raise exception 'Revisa la cuenta del proveedor'; end if;
  return code;
end;
$$;

create or replace function sinvararse_private.has_crane()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from sinvararse_private.provider_invitations
    where user_id = auth.uid() and redeemed_at is not null and code_hash = crane_approval);
$$;
revoke all on function sinvararse_private.has_crane(),
  public.admin_issue_crane_invitation(uuid,text,public.service_type[],public.vehicle_type[],boolean,boolean)
  from public, anon, authenticated;
grant execute on function sinvararse_private.has_crane(),
  public.admin_issue_crane_invitation(uuid,text,public.service_type[],public.vehicle_type[],boolean,boolean)
  to authenticated;

drop policy if exists crane_visibility on public.service_requests;
create policy crane_visibility on public.service_requests as restrictive for select to authenticated
  using (status <> 'open' or client_id = (select auth.uid()) or not needs_crane
    or (select sinvararse_private.has_crane()) or (select public.is_admin()));
drop policy if exists crane_acceptance on public.service_requests;
create policy crane_acceptance on public.service_requests as restrictive for update to authenticated
  using (status <> 'open' or not needs_crane or (select sinvararse_private.has_crane()))
  with check (true);

commit;
