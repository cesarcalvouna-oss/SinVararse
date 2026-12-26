begin;

do $$
begin
  if to_regtype('public.user_role') is null then
    create type public.user_role as enum ('client', 'provider', 'admin');
  end if;
  if to_regtype('public.verification_status') is null then
    create type public.verification_status as enum ('pending', 'approved', 'rejected');
  end if;
  if to_regtype('public.vehicle_type') is null then
    create type public.vehicle_type as enum ('bicicleta', 'moto', 'carro', 'camioneta', 'camion');
  end if;
  if to_regtype('public.service_type') is null then
    create type public.service_type as enum ('grua', 'traslado', 'mecanico');
  end if;
  if to_regtype('public.request_status') is null then
    create type public.request_status as enum ('open', 'accepted', 'on_the_way', 'arrived', 'completed', 'cancelled');
  end if;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone_whatsapp text check (phone_whatsapp ~ '^\+[1-9][0-9]{1,14}$'),
  role public.user_role not null default 'client',
  created_at timestamptz not null default now()
);

create table if not exists public.provider_profiles (
  id uuid primary key references public.profiles (id) on delete cascade,
  services text[] not null default '{}',
  vehicle_types text[] not null default '{}',
  city text not null default 'San Cristóbal',
  verification_status public.verification_status not null default 'pending',
  id_document_url text,
  is_online boolean not null default false,
  current_lat double precision check (current_lat between -90 and 90),
  current_lng double precision check (current_lng between -180 and 180),
  location_updated_at timestamptz
);

create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.profiles (id),
  provider_id uuid references public.profiles (id),
  vehicle_type public.vehicle_type not null,
  service_type public.service_type not null,
  description text not null,
  photo_url text,
  pickup_lat double precision not null check (pickup_lat between -90 and 90),
  pickup_lng double precision not null check (pickup_lng between -180 and 180),
  pickup_reference text not null,
  status public.request_status not null default 'open',
  estimated_price_usd numeric check (estimated_price_usd >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status = 'open' and provider_id is null)
    or (status in ('accepted', 'on_the_way', 'arrived', 'completed') and provider_id is not null)
    or status = 'cancelled'
  ),
  check (client_id <> provider_id)
);

create table if not exists public.request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.service_requests (id) on delete cascade,
  actor_id uuid not null references public.profiles (id),
  status text not null,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.service_requests (id) on delete cascade,
  client_id uuid not null references public.profiles (id),
  provider_id uuid not null references public.profiles (id),
  rating int not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);

create index if not exists provider_profiles_verification_status_idx on public.provider_profiles (verification_status);
create index if not exists provider_profiles_approved_online_idx on public.provider_profiles (city, id)
  where verification_status = 'approved' and is_online;
create index if not exists service_requests_client_idx on public.service_requests (client_id);
create index if not exists service_requests_provider_idx on public.service_requests (provider_id);
create index if not exists service_requests_status_compatibility_idx on public.service_requests (status, service_type, vehicle_type);
create index if not exists request_events_request_created_idx on public.request_events (request_id, created_at);
create index if not exists request_events_actor_idx on public.request_events (actor_id);
create index if not exists reviews_client_idx on public.reviews (client_id);
create index if not exists reviews_provider_idx on public.reviews (provider_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  signup_role public.user_role := 'client';
begin
  if new.raw_user_meta_data ->> 'role' = 'provider' then
    signup_role := 'provider';
  end if;

  insert into public.profiles (id, full_name, phone_whatsapp, role)
  values (
    new.id,
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'phone_whatsapp'), ''),
    signup_role
  );

  if signup_role = 'provider' then
    insert into public.provider_profiles (id) values (new.id);
  end if;

  return new;
end;
$$;

create or replace trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

insert into public.profiles (id, full_name, phone_whatsapp, role)
select
  id,
  nullif(btrim(raw_user_meta_data ->> 'full_name'), ''),
  nullif(btrim(raw_user_meta_data ->> 'phone_whatsapp'), ''),
  case when raw_user_meta_data ->> 'role' = 'provider'
    then 'provider'::public.user_role else 'client'::public.user_role end
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

insert into public.provider_profiles (id)
select id from public.profiles where role = 'provider'
on conflict (id) do nothing;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = 'admin'
  );
$$;

create or replace function public.guard_provider_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' then
    if new.verification_status is distinct from old.verification_status
      and not public.is_admin() then
      raise exception 'Solo un administrador puede verificar proveedores' using errcode = '42501';
    end if;
    if old.id is distinct from auth.uid()
      and (new.is_online, new.current_lat, new.current_lng, new.location_updated_at)
        is distinct from (old.is_online, old.current_lat, old.current_lng, old.location_updated_at) then
      raise exception 'Solo el proveedor puede editar su disponibilidad o ubicación' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create or replace trigger guard_provider_profile_update
before update on public.provider_profiles
for each row execute function public.guard_provider_profile_update();

create or replace function public.update_service_request()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated' and not (
    (old.status = 'open' and new.status = 'accepted' and old.provider_id is null)
    or (
      new.provider_id = old.provider_id
      and (
        (old.status = 'accepted' and new.status = 'on_the_way')
        or (old.status = 'on_the_way' and new.status = 'arrived')
        or (old.status = 'arrived' and new.status = 'completed')
      )
    )
  ) then
    raise exception 'Transición de solicitud no permitida' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace trigger set_service_request_updated_at
before update on public.service_requests
for each row execute function public.update_service_request();

revoke all on function public.handle_new_user(), public.is_admin(),
  public.guard_provider_profile_update(), public.update_service_request() from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;

alter table public.profiles enable row level security;
alter table public.provider_profiles enable row level security;
alter table public.service_requests enable row level security;
alter table public.request_events enable row level security;
alter table public.reviews enable row level security;

revoke all on public.profiles, public.provider_profiles, public.service_requests,
  public.request_events, public.reviews from public, anon, authenticated;

grant select, update (full_name, phone_whatsapp) on public.profiles to authenticated;
grant select (id, services, vehicle_types, city, verification_status, is_online,
  current_lat, current_lng, location_updated_at),
  update (is_online, current_lat, current_lng, location_updated_at, verification_status)
  on public.provider_profiles to authenticated;
grant select, insert (client_id, vehicle_type, service_type, description, photo_url,
  pickup_lat, pickup_lng, pickup_reference),
  update (provider_id, status, estimated_price_usd) on public.service_requests to authenticated;
grant select on public.request_events to authenticated;
-- Mantener el permiso de lectura del comprobante si ya se aplicó el flujo cliente.
grant select (request_id), insert (request_id, client_id, provider_id, rating, comment)
  on public.reviews to authenticated;

drop policy if exists profiles_read_self_or_admin on public.profiles;
create policy profiles_read_self_or_admin on public.profiles
for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists provider_profiles_read on public.provider_profiles;
create policy provider_profiles_read on public.provider_profiles
for select to authenticated
using (
  id = (select auth.uid())
  or (select public.is_admin())
  or (
    verification_status = 'approved'
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and role = 'client'
    )
  )
);

drop policy if exists provider_profiles_update_self_or_admin on public.provider_profiles;
create policy provider_profiles_update_self_or_admin on public.provider_profiles
for update to authenticated
using (id = (select auth.uid()) or (select public.is_admin()))
with check (id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists service_requests_read on public.service_requests;
create policy service_requests_read on public.service_requests
for select to authenticated
using (
  client_id = (select auth.uid())
  or provider_id = (select auth.uid())
  or (select public.is_admin())
  or (
    status = 'open'
    and exists (
      select 1 from public.provider_profiles p
      where p.id = (select auth.uid())
        and p.verification_status = 'approved' and p.is_online
        and service_requests.service_type::text = any (p.services)
        and service_requests.vehicle_type::text = any (p.vehicle_types)
    )
  )
);

drop policy if exists service_requests_create_own on public.service_requests;
create policy service_requests_create_own on public.service_requests
for insert to authenticated
with check (
  client_id = (select auth.uid())
  and status = 'open' and provider_id is null
  and exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'client'
  )
);

drop policy if exists service_requests_update_as_provider on public.service_requests;
create policy service_requests_update_as_provider on public.service_requests
for update to authenticated
using (
  exists (
    select 1 from public.provider_profiles p
    where p.id = (select auth.uid())
      and p.verification_status = 'approved' and p.is_online
      and (
        service_requests.provider_id = p.id
        or (
          service_requests.status = 'open'
          and service_requests.service_type::text = any (p.services)
          and service_requests.vehicle_type::text = any (p.vehicle_types)
        )
      )
  )
)
with check (provider_id = (select auth.uid()));

drop policy if exists request_events_read_participant_or_admin on public.request_events;
create policy request_events_read_participant_or_admin on public.request_events
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1 from public.service_requests r
    where r.id = request_events.request_id
      and (r.client_id = (select auth.uid()) or r.provider_id = (select auth.uid()))
  )
);

drop policy if exists reviews_create_for_completed_request on public.reviews;
create policy reviews_create_for_completed_request on public.reviews
for insert to authenticated
with check (
  client_id = (select auth.uid())
  and exists (
    select 1 from public.service_requests r
    where r.id = reviews.request_id and r.status = 'completed'
      and r.client_id = reviews.client_id and r.provider_id = reviews.provider_id
  )
);

commit;
