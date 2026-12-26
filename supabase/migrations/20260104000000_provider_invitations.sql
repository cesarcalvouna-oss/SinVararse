begin;

-- El rol enviado por el teléfono nunca autoriza un alta de proveedor.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone_whatsapp, role)
  values (
    new.id,
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'phone_whatsapp'), ''),
    'client'
  );
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke update (verification_status) on public.provider_profiles from public, anon, authenticated;

update public.provider_profiles set is_online = false
where verification_status <> 'approved' and is_online;

alter table public.provider_profiles drop constraint if exists only_approved_online;
alter table public.provider_profiles add constraint only_approved_online
  check (not is_online or verification_status = 'approved');

create schema if not exists sinvararse_private;
revoke all on schema sinvararse_private from public, anon, authenticated;

create table if not exists sinvararse_private.provider_invitations (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  code_hash bytea not null,
  services public.service_type[] not null,
  vehicles public.vehicle_type[] not null,
  issued_at timestamptz not null,
  expires_at timestamptz not null,
  redeemed_at timestamptz
);
alter table sinvararse_private.provider_invitations enable row level security;
revoke all on sinvararse_private.provider_invitations from public, anon, authenticated;

-- Solo el operador de SQL Editor, tras verificar la identidad y la prueba presencial.
create or replace function sinvararse_private.invitar_proveedor(
  correo text, servicios public.service_type[], vehiculos public.vehicle_type[]
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  target_id uuid;
  invitation_code text := gen_random_uuid()::text;
begin
  if coalesce(cardinality(servicios), 0) = 0 or coalesce(cardinality(vehiculos), 0) = 0
     or array_position(servicios, null) is not null or array_position(vehiculos, null) is not null then
    raise exception 'Indica los servicios y vehículos aprobados en la prueba';
  end if;

  select p.id into strict target_id
    from auth.users u join public.profiles p on p.id = u.id
    left join public.provider_profiles pp on pp.id = p.id
    where lower(u.email) = lower(btrim(correo)) and u.email_confirmed_at is not null
      and ((p.role = 'client' and pp.id is null)
        or (p.role = 'provider' and pp.verification_status = 'pending'))
    for update of p;

  insert into sinvararse_private.provider_invitations
    (user_id, code_hash, services, vehicles, issued_at, expires_at)
  values (target_id, sha256(convert_to(invitation_code, 'UTF8')), servicios, vehiculos, now(), now() + interval '48 hours')
  on conflict (user_id) do update
    set code_hash = excluded.code_hash, services = excluded.services, vehicles = excluded.vehicles,
        issued_at = excluded.issued_at, expires_at = excluded.expires_at, redeemed_at = null;
  return invitation_code;
exception
  when no_data_found or too_many_rows then
    raise exception 'Verifica el correo: debe identificar una sola cuenta confirmada de cliente o proveedor pendiente';
end;
$$;

revoke all on function sinvararse_private.invitar_proveedor(text, public.service_type[], public.vehicle_type[])
  from public, anon, authenticated;

create or replace function public.redeem_provider_invitation(invitation_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
  account_role public.user_role;
  existing_status public.verification_status;
  invitation sinvararse_private.provider_invitations%rowtype;
begin
  select role into account_role from public.profiles where id = account_id for update;
  if not found or account_role = 'admin' then return 'invalid'; end if;

  select verification_status into existing_status
    from public.provider_profiles where id = account_id for update;
  if (account_role = 'client' and existing_status is not null)
     or (account_role = 'provider' and existing_status is distinct from 'pending') then
    return 'invalid';
  end if;

  if exists (
    select 1 from public.service_requests where client_id = account_id
      and status not in ('completed', 'cancelled')
  ) then return 'active_request'; end if;

  update sinvararse_private.provider_invitations
    set redeemed_at = clock_timestamp()
    where user_id = account_id and redeemed_at is null and expires_at > clock_timestamp()
      and code_hash = sha256(convert_to(lower(btrim(invitation_code)), 'UTF8'))
    returning * into invitation;
  if not found then return 'invalid'; end if;

  update public.profiles set role = 'provider' where id = account_id;
  insert into public.provider_profiles (id, services, vehicle_types, verification_status, is_online)
  values (account_id, invitation.services::text[], invitation.vehicles::text[], 'approved', false)
  on conflict (id) do update
    set services = excluded.services, vehicle_types = excluded.vehicle_types,
        verification_status = 'approved', is_online = false;
  return 'activated';
end;
$$;

revoke all on function public.redeem_provider_invitation(text) from public, anon, authenticated;
grant execute on function public.redeem_provider_invitation(text) to authenticated;

commit;

select 'OK: registro de clientes e invitaciones de proveedores configurados' as resultado;
