begin;

create table if not exists sinvararse_private.complaints (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references public.profiles(id) on delete cascade,
  service_id uuid references public.service_requests(id) on delete set null,
  body text not null check (length(body) between 10 and 1200),
  sent_at timestamptz not null default now(),
  read_at timestamptz
);
alter table sinvararse_private.complaints enable row level security;
revoke all on sinvararse_private.complaints from public, anon, authenticated;
create index if not exists complaint_sender_time on sinvararse_private.complaints(sender, sent_at desc);
create index if not exists complaint_status_time on sinvararse_private.complaints((read_at is null), sent_at desc, id);

create or replace function public.send_complaint(message text, job uuid default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  author uuid := auth.uid();
  ticket uuid;
  content text := btrim(message, E' \n\t\r');
begin
  if content is null or length(content) not between 10 and 1200 then
    raise exception 'Mensaje no válido' using errcode='22023';
  end if;
  perform 1 from public.profiles p join auth.users u on u.id=p.id
    where p.id=author and u.email_confirmed_at is not null for update of p;
  if not found or (job is not null and not exists (
    select from public.service_requests where id=job and author in (client_id,provider_id)
  )) then
    raise exception 'Cuenta o servicio no disponible' using errcode='42501';
  end if;
  if exists (select from sinvararse_private.complaints where sender=author
      and sent_at > now()-interval '1 hour' offset 4) then
    raise exception 'Límite de reclamos alcanzado' using errcode='PT429';
  end if;
  insert into sinvararse_private.complaints (sender, service_id, body)
    values (author, job, content) returning id into ticket;
  return ticket;
end;
$$;

create or replace function public.unread_complaints()
returns bigint language sql stable security definer set search_path = ''
as $$
  select count(*) from sinvararse_private.complaints
  where (select public.is_invitation_admin()) and read_at is null
$$;

create or replace function public.complaint_inbox(unread boolean, page_number integer default 0)
returns table (ticket uuid, full_name text, email text, service_id uuid, service_type public.service_type,
  body text, sent_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select c.id,p.full_name,u.email::text,c.service_id,s.service_type,c.body,c.sent_at
  from sinvararse_private.complaints c join public.profiles p on p.id=c.sender
  join auth.users u on u.id=c.sender left join public.service_requests s on s.id=c.service_id
  where (select public.is_invitation_admin()) and (c.read_at is null)=unread
  order by c.sent_at desc,c.id limit 21 offset greatest(page_number,0)::bigint*20
$$;

create or replace function public.mark_complaint(ticket uuid, as_read boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update sinvararse_private.complaints set read_at=case when as_read then now() end
    where id=ticket and public.is_invitation_admin() and as_read is not null;
  if not found then raise exception 'Reclamo no disponible' using errcode='42501'; end if;
end;
$$;

revoke all on function public.send_complaint(text,uuid), public.unread_complaints(),
  public.complaint_inbox(boolean,integer), public.mark_complaint(uuid,boolean) from public, anon;
grant execute on function public.send_complaint(text,uuid), public.unread_complaints(),
  public.complaint_inbox(boolean,integer), public.mark_complaint(uuid,boolean) to authenticated;
commit;
