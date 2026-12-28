begin;

create or replace function sinvararse_private.verified_pair(customer uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.my_identity()='approved' and exists (
    select from sinvararse_private.identity_checks where user_id=customer and state='approved'
  )
$$;
revoke all on function sinvararse_private.verified_pair(uuid) from public, anon;
grant execute on function sinvararse_private.verified_pair(uuid) to authenticated;

-- El contacto del proveedor asignado se obtiene con request_provider_contact, no con el directorio GPS.
drop policy if exists private_provider_location on public.provider_profiles;
create policy private_provider_location on public.provider_profiles as restrictive for select to authenticated
  using (id=(select auth.uid()) or (select public.is_admin()));
drop policy if exists verified_request_photo on storage.objects;
create policy verified_request_photo on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'request-photos' or (select public.my_identity())='approved');

drop policy if exists verified_customer on public.service_requests;
create policy verified_customer on public.service_requests as restrictive for insert to authenticated
  with check ((select public.my_identity())='approved');
drop policy if exists verified_dispatch on public.service_requests;
create policy verified_dispatch on public.service_requests as restrictive for select to authenticated
  using (status <> 'open' or client_id=(select auth.uid()) or sinvararse_private.verified_pair(client_id));
drop policy if exists verified_acceptance on public.service_requests;
create policy verified_acceptance on public.service_requests as restrictive for update to authenticated
  using (status <> 'open' or sinvararse_private.verified_pair(client_id));

-- La invitación sigue siendo obligatoria, pero por sí sola no habilita al proveedor.
create or replace function sinvararse_private.require_provider_identity()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.verification_status='approved' and not exists (
    select from sinvararse_private.identity_checks where user_id=new.id and state='approved'
  ) then raise exception 'Verifica tu identidad antes de afiliarte' using errcode='42501'; end if;
  return new;
end;
$$;
revoke all on function sinvararse_private.require_provider_identity() from public, anon, authenticated;
create or replace trigger check_provider_identity before insert or update of verification_status
  on public.provider_profiles for each row execute function sinvararse_private.require_provider_identity();
commit;
