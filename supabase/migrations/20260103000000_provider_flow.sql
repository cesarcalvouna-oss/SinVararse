begin;

create or replace function public.request_client_contact(request_uuid uuid)
returns table (full_name text, phone_whatsapp text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, p.phone_whatsapp
  from public.service_requests r
  join public.profiles p on p.id = r.client_id
  join public.provider_profiles pp on pp.id = r.provider_id and pp.verification_status = 'approved'
  where r.id = request_uuid and r.provider_id = (select auth.uid())
    and r.status in ('accepted', 'on_the_way', 'arrived');
$$;

revoke all on function public.request_client_contact(uuid) from public, anon, authenticated;
grant execute on function public.request_client_contact(uuid) to authenticated;

create or replace function public.record_provider_request_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.provider_id = auth.uid()
    and new.status is distinct from old.status
    and new.status in ('accepted', 'on_the_way', 'arrived', 'completed') then
    insert into public.request_events (request_id, actor_id, status)
    values (new.id, new.provider_id, new.status::text);
  end if;
  return null;
end;
$$;

create or replace trigger record_provider_request_status
after update of status on public.service_requests
for each row execute function public.record_provider_request_status();

drop policy if exists provider_open_requests_broadcast on realtime.messages;
create policy provider_open_requests_broadcast on realtime.messages
for select to authenticated
using (
  (select realtime.topic()) = 'provider-open-requests'
  and topic = 'provider-open-requests'
  and extension = 'broadcast'
  and exists (
    select 1 from public.provider_profiles
    where id = (select auth.uid()) and verification_status = 'approved' and is_online
  )
);

create or replace function public.notify_provider_open_requests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op <> 'DELETE' and new.status = 'open')
    or (tg_op <> 'INSERT' and old.status = 'open') then
    perform realtime.send('{}'::jsonb, 'open-requests-changed', 'provider-open-requests', true);
  end if;
  return null;
end;
$$;

create or replace trigger notify_provider_open_requests
after insert or update or delete on public.service_requests
for each row execute function public.notify_provider_open_requests();

revoke all on function public.record_provider_request_status(), public.notify_provider_open_requests()
from public, anon, authenticated;

commit;
