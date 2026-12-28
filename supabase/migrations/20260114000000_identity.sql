begin;

create table if not exists sinvararse_private.identity_checks (
  user_id uuid primary key references public.profiles on delete cascade,
  ticket uuid not null unique default gen_random_uuid(),
  state text not null default 'pending' check(state in ('pending','approved','rejected','withdrawn','expired')),
  submitted timestamptz not null default now(),
  reviewer uuid references auth.users on delete set null,
  decided timestamptz,
  document bytea,
  selfie bytea,
  check (case when state='pending' then
    document is not null and selfie is not null and document <> selfie
    and length(document) between 1024 and 500000 and substr(document,1,3) = '\xffd8ff'::bytea
    and length(selfie) between 1024 and 300000 and substr(selfie,1,3) = '\xffd8ff'::bytea
    else document is null and selfie is null end),
  check (reviewer <> user_id)
);
alter table sinvararse_private.identity_checks enable row level security;
revoke all on sinvararse_private.identity_checks from public, anon, authenticated;

create or replace function public.my_identity()
returns text language sql stable security definer set search_path = ''
as $$
  select case when public.is_invitation_admin() then 'operator' else coalesce((
    select case when state='pending' and submitted <= now()-interval '7 days' then 'expired' else state end
    from sinvararse_private.identity_checks where user_id=auth.uid()
  ), 'missing') end
$$;

create or replace function public.submit_identity(card text, portrait text, consent boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if consent is not true or public.is_invitation_admin() or length(card)>670000 or length(portrait)>401000
    then raise exception 'Solicitud no válida' using errcode='42501'; end if;
  perform 1 from public.profiles p join auth.users u on u.id=p.id
    where p.id=auth.uid() and u.email_confirmed_at is not null and length(trim(p.full_name)) between 2 and 150
    for update of p;
  if not found then raise exception 'Comprueba tu nombre y correo'; end if;
  insert into sinvararse_private.identity_checks as c (user_id, document, selfie)
  values (auth.uid(),decode(card,'base64'),decode(portrait,'base64'))
  on conflict (user_id) do update set ticket=excluded.ticket, submitted=now(), state='pending',
    document=excluded.document, selfie=excluded.selfie, reviewer=null, decided=null
  where (c.state in ('rejected','withdrawn','expired') and c.submitted < now()-interval '1 minute')
     or (c.state='pending' and c.submitted <= now()-interval '7 days');
  if not found then raise exception 'No se permite reenviar todavía'; end if;
end;
$$;

create or replace function public.withdraw_identity()
returns void language sql security definer set search_path = ''
as $$
  update sinvararse_private.identity_checks set state='withdrawn',document=null,selfie=null
  where user_id=auth.uid() and state='pending'
$$;

create or replace function public.identity_queue()
returns table (ticket uuid, full_name text, role public.user_role, submitted timestamptz)
language sql stable security definer set search_path = ''
as $$
  select c.ticket,p.full_name,p.role,c.submitted from sinvararse_private.identity_checks c
  join public.profiles p on p.id=c.user_id
  where (select public.is_invitation_admin()) and c.user_id<>auth.uid()
    and c.state='pending' and c.submitted>now()-interval '7 days'
  order by c.submitted limit 100
$$;

create or replace function public.inspect_identity(review_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('card',replace(encode(document,'base64'),E'\n',''),
    'portrait',replace(encode(selfie,'base64'),E'\n',''))
  from sinvararse_private.identity_checks
  where public.is_invitation_admin() and user_id<>auth.uid() and ticket=review_id
    and state='pending' and submitted>now()-interval '7 days'
$$;

create or replace function public.decide_identity(review_id uuid, matches boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update sinvararse_private.identity_checks
  set state=case when matches then 'approved' else 'rejected' end,
    reviewer=auth.uid(),decided=now(),document=null,selfie=null
  where public.is_invitation_admin() and user_id<>auth.uid() and ticket=review_id
    and state='pending' and submitted>now()-interval '7 days' and matches is not null;
  if not found then raise exception 'Revisión no disponible' using errcode='42501'; end if;
end;
$$;

create or replace function sinvararse_private.lock_reviewed_name()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.full_name is distinct from old.full_name and exists (
    select from sinvararse_private.identity_checks where user_id=old.id and state in ('pending','approved')
  ) then raise exception 'Nombre en verificación' using errcode='42501'; end if;
  return new;
end;
$$;
create or replace trigger protect_identity before update of full_name on public.profiles
  for each row execute function sinvararse_private.lock_reviewed_name();

revoke all on function sinvararse_private.lock_reviewed_name(), public.my_identity(),
  public.submit_identity(text,text,boolean),public.withdraw_identity(),public.identity_queue(),
  public.inspect_identity(uuid),public.decide_identity(uuid,boolean) from public, anon, authenticated;
grant execute on function public.my_identity(),public.submit_identity(text,text,boolean),
  public.withdraw_identity(),public.identity_queue(),public.inspect_identity(uuid),
  public.decide_identity(uuid,boolean) to authenticated;

-- En Supabase, si no se puede programar la limpieza debe fallar toda la migración.
do $$
begin
  if exists (select from pg_available_extensions where name='pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('sinvararse-expire-identity','*/15 * * * *',
      $job$update sinvararse_private.identity_checks set state='expired',document=null,selfie=null
        where state='pending' and submitted <= now()-interval '7 days'$job$);
  elsif exists (select from pg_roles where rolname='supabase_admin') then
    raise exception 'Se necesita pg_cron';
  end if;
end;
$$;
commit;
