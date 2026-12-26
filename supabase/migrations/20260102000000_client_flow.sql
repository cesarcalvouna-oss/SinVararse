begin;

create or replace function public.request_provider_contact(request_uuid uuid)
returns table (full_name text, phone_whatsapp text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, p.phone_whatsapp
  from public.service_requests r
  join public.profiles p on p.id = r.provider_id and p.role = 'provider'
  join public.provider_profiles pp on pp.id = p.id and pp.verification_status = 'approved'
  where r.id = request_uuid and r.client_id = (select auth.uid());
$$;

revoke all on function public.request_provider_contact(uuid) from public, anon, authenticated;
grant execute on function public.request_provider_contact(uuid) to authenticated;

grant select (request_id) on public.reviews to authenticated;

drop policy if exists reviews_read_own_receipt on public.reviews;
create policy reviews_read_own_receipt on public.reviews
for select to authenticated
using (client_id = (select auth.uid()));

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'service_requests'
  ) then
    alter publication supabase_realtime add table public.service_requests;
  end if;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'request-photos', 'request-photos', false, 5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists request_photos_upload_own on storage.objects;
create policy request_photos_upload_own on storage.objects
for insert to authenticated
with check (
  bucket_id = 'request-photos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = 'client'
  )
);

commit;
