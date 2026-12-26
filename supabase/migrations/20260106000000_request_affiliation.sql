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

commit;
