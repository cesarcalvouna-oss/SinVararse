-- También sustituye las funciones de la versión piloto que comprobaba el rol global.
begin;

-- El único operador del panel no necesita privilegios globales sobre la app.
create table if not exists sinvararse_private.invitation_owner (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users(id) on delete cascade,
  confirmed_email text not null
);
alter table sinvararse_private.invitation_owner enable row level security;
revoke all on sinvararse_private.invitation_owner from public, anon, authenticated;

create or replace function public.is_invitation_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from sinvararse_private.invitation_owner o
    join auth.users u on u.id = o.user_id
    where o.user_id = auth.uid() and u.email_confirmed_at is not null
      and lower(u.email) = o.confirmed_email
  );
$$;

revoke all on function public.is_invitation_admin() from public, anon, authenticated;
grant execute on function public.is_invitation_admin() to authenticated;

create or replace function public.admin_provider_candidate(candidate_email text)
returns table (id uuid, full_name text, email text, phone_whatsapp text, has_invitation boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_invitation_admin() then
    raise exception 'Solo administradores' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, u.email::text, p.phone_whatsapp,
      coalesce(i.redeemed_at is null and i.expires_at > now(), false)
    from auth.users u join public.profiles p on p.id = u.id
      left join public.provider_profiles pp on pp.id = p.id
      left join sinvararse_private.provider_invitations i on i.user_id = p.id
    where lower(u.email) = lower(btrim(candidate_email)) and u.email_confirmed_at is not null and u.id <> auth.uid()
      and ((p.role = 'client' and pp.id is null)
        or (p.role = 'provider' and pp.verification_status = 'pending'));
end;
$$;

create or replace function public.admin_issue_invitation(
  candidate_id uuid, candidate_email text, services public.service_type[], vehicles public.vehicle_type[],
  interview_passed boolean, practical_test_passed boolean
)
returns text
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_invitation_admin() or candidate_id = auth.uid() then
    raise exception 'Solo administradores' using errcode = '42501';
  end if;
  if interview_passed is not true or practical_test_passed is not true then
    raise exception 'Confirma la entrevista y la prueba presencial';
  end if;
  perform 1 from auth.users where id = candidate_id and email = candidate_email
    and email_confirmed_at is not null for share;
  if not found then raise exception 'Vuelve a consultar la cuenta'; end if;
  return sinvararse_private.invitar_proveedor(candidate_email, services, vehicles);
end;
$$;

create or replace function public.admin_recent_invitations()
returns table (id uuid, full_name text, email text, issued_at timestamptz, expires_at timestamptz, status text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_invitation_admin() then
    raise exception 'Solo administradores' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, u.email::text, i.issued_at, i.expires_at,
      case when i.redeemed_at is not null then 'used'
           when i.expires_at <= now() then 'expired' else 'active' end
    from sinvararse_private.provider_invitations i
      join public.profiles p on p.id = i.user_id
      join auth.users u on u.id = p.id
    order by i.issued_at desc limit 20;
end;
$$;

create or replace function public.admin_revoke_invitation(candidate_id uuid, issued timestamptz)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_invitation_admin() then
    raise exception 'Solo administradores' using errcode = '42501';
  end if;
  delete from sinvararse_private.provider_invitations
    where user_id = candidate_id and issued_at = issued and redeemed_at is null and expires_at > now();
  return found;
end;
$$;

revoke all on function public.admin_provider_candidate(text),
  public.admin_issue_invitation(uuid, text, public.service_type[], public.vehicle_type[], boolean, boolean),
  public.admin_recent_invitations(), public.admin_revoke_invitation(uuid, timestamptz)
  from public, anon, authenticated;
grant execute on function public.admin_provider_candidate(text),
  public.admin_issue_invitation(uuid, text, public.service_type[], public.vehicle_type[], boolean, boolean),
  public.admin_recent_invitations(), public.admin_revoke_invitation(uuid, timestamptz)
  to authenticated;

commit;
