begin;

-- Una solicitud y un cambio de rol simultáneos deben esperar por la misma fila.
alter policy service_requests_create_own on public.service_requests
with check (
  client_id = (select auth.uid())
  and status = 'open' and provider_id is null
  and exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'client'
    for share
  )
);

create or replace function public.cancel_open_request(request_uuid uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  update public.service_requests set status = 'cancelled'
    where id = request_uuid and client_id = auth.uid() and status = 'open' and provider_id is null;
  if not found then return false; end if;
  insert into public.request_events (request_id, actor_id, status)
    values (request_uuid, auth.uid(), 'cancelled');
  return true;
end;
$$;

revoke all on function public.cancel_open_request(uuid) from public, anon, authenticated;
grant execute on function public.cancel_open_request(uuid) to authenticated;

commit;
