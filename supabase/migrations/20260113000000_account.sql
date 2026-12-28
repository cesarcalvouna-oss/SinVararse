begin;

create table if not exists sinvararse_private.avatars (
  user_id uuid primary key references public.profiles on delete cascade,
  jpeg bytea not null check (length(jpeg) between 32 and 100000 and substr(jpeg,1,3) = '\xffd8ff'::bytea)
);
alter table sinvararse_private.avatars enable row level security;
revoke all on sinvararse_private.avatars from public, anon, authenticated;

create or replace function public.save_avatar(photo text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if photo is null then
    delete from sinvararse_private.avatars where user_id = auth.uid();
  elsif length(photo) <= 134000 then
    insert into sinvararse_private.avatars values (auth.uid(), decode(photo,'base64'))
    on conflict (user_id) do update set jpeg = excluded.jpeg;
  else raise exception 'Imagen demasiado grande';
  end if;
end;
$$;

create or replace function public.my_avatar()
returns text language sql stable security definer set search_path = ''
as $$
  select replace(encode(jpeg,'base64'), E'\n','') from sinvararse_private.avatars where user_id = auth.uid()
$$;

create or replace function public.my_activity()
returns jsonb language sql stable security invoker set search_path = ''
as $$
  with jobs as (
    select id, service_type, status, created_at, provider_id = (select auth.uid()) as providing
    from public.service_requests
    where (select auth.uid()) in (client_id, provider_id)
  )
  select jsonb_build_object(
    'total', count(*),
    'completed', count(*) filter (where status = 'completed'),
    'cancelled', count(*) filter (where status = 'cancelled'),
    'recent', coalesce((select jsonb_agg(j order by created_at desc, id)
      from (select * from jobs order by created_at desc, id limit 20) j),'[]')
  ) from jobs
$$;

revoke all on function public.save_avatar(text), public.my_avatar(), public.my_activity() from public, anon;
grant execute on function public.save_avatar(text), public.my_avatar(), public.my_activity() to authenticated;
commit;
