begin;

create unique index if not exists one_active_request_per_client
  on public.service_requests (client_id) where status not in ('completed', 'cancelled');
create index if not exists service_requests_client_time
  on public.service_requests (client_id, created_at desc);

create or replace function sinvararse_private.guard_request()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then return new; end if; -- DB migrations and seed; RLS still applies to API roles.
  if new.client_id is distinct from auth.uid() then
    raise exception 'Cuenta incorrecta' using errcode = '42501';
  end if;
  if length(btrim(new.description)) not between 1 and 300
    or length(btrim(new.pickup_reference)) not between 1 and 160
    or (new.photo_url is not null and (
      length(new.photo_url) > 180 or split_part(new.photo_url, '/', 1) <> new.client_id::text
      or new.photo_url !~ '^[0-9a-f-]+/[a-zA-Z0-9_-]+\.(jpg|png|webp|heic|heif|gif)$'
    )) then
    raise exception 'Datos de solicitud inválidos' using errcode = '22023';
  end if;
  perform 1 from public.profiles where id = new.client_id for update;
  if exists (select 1 from public.service_requests where client_id = new.client_id
    and created_at > now() - interval '10 minutes' offset 4) then
    raise exception 'Demasiadas solicitudes';
  end if;
  return new;
end;
$$;
revoke all on function sinvararse_private.guard_request() from public, anon, authenticated;
create or replace trigger guard_request before insert on public.service_requests
  for each row execute function sinvararse_private.guard_request();

commit;
