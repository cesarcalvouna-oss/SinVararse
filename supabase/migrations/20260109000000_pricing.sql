begin;

-- Append-only: a correction never changes a previously reported payment.
create table if not exists sinvararse_private.tariffs (
  id uuid primary key default gen_random_uuid(),
  published_at timestamptz not null default clock_timestamp(),
  operator uuid not null references public.profiles,
  ves numeric not null check (ves between 0.000001 and 99999999 and ves = round(ves, 6)),
  cop numeric not null check (cop between 0.000001 and 99999999 and cop = round(cop, 6)),
  annual numeric, grua numeric, traslado numeric, mecanico numeric,
  commission numeric check (commission between 0 and 100 and commission = round(commission, 2))
);
create index if not exists tariffs_latest on sinvararse_private.tariffs (published_at desc);
alter table sinvararse_private.tariffs enable row level security;
revoke all on sinvararse_private.tariffs from public, anon, authenticated;

create or replace function public.current_tariff()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', id, 'day', (published_at at time zone 'America/Caracas')::date,
    'today', (now() at time zone 'America/Caracas')::date,
    'ves', ves::text, 'cop', cop::text, 'annual', annual::text,
    'grua', grua::text, 'traslado', traslado::text, 'mecanico', mecanico::text,
    'commission', commission::text
  ) from sinvararse_private.tariffs order by published_at desc limit 1;
$$;

create or replace function public.admin_publish_tariff(
  previous_id uuid, bolivars numeric, pesos numeric, yearly numeric,
  towing numeric, transport numeric, mechanic numeric, percent_fee numeric
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare price numeric;
begin
  if not public.is_invitation_admin() then raise insufficient_privilege; end if;
  foreach price in array array[yearly,towing,transport,mechanic] loop
    if price is not null and (price not between 0.01 and 999999 or price <> round(price,2)) then
      raise exception 'Precio inválido' using errcode = '22023';
    end if;
  end loop;
  lock table sinvararse_private.tariffs in share row exclusive mode;
  if previous_id is distinct from (public.current_tariff()->>'id')::uuid then
    raise exception 'Tarifa modificada. Actualiza antes de publicar.';
  end if;
  insert into sinvararse_private.tariffs(operator,ves,cop,annual,grua,traslado,mecanico,commission)
  values(auth.uid(),trim_scale(bolivars),trim_scale(pesos),trim_scale(yearly),
    trim_scale(towing),trim_scale(transport),trim_scale(mechanic),trim_scale(percent_fee));
  return public.current_tariff();
end;
$$;

create table if not exists sinvararse_private.payments (
  id uuid primary key default gen_random_uuid(),
  tariff_id uuid not null references sinvararse_private.tariffs,
  client_id uuid not null references public.profiles,
  request_id uuid references public.service_requests,
  provider_id uuid references public.profiles,
  currency text not null check (currency in ('USD','VES','COP')),
  amount numeric not null check (amount > 0),
  usd numeric not null check (usd > 0),
  receipt text not null check (length(receipt) between 3 and 80),
  reported_at timestamptz not null default now(),
  state text not null default 'pending' check (state in ('pending','confirmed','rejected')),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles,
  fee_usd numeric,
  settled_at timestamptz,
  check ((request_id is null) = (provider_id is null))
);
create unique index if not exists single_service_payment on sinvararse_private.payments(request_id)
  where state <> 'rejected';
create unique index if not exists pending_annual_payment on sinvararse_private.payments(client_id)
  where request_id is null and state = 'pending';
create index if not exists client_payments on sinvararse_private.payments(client_id, reported_at desc);
create index if not exists provider_payments on sinvararse_private.payments(provider_id, reported_at desc);
alter table sinvararse_private.payments enable row level security;
revoke all on sinvararse_private.payments from public, anon, authenticated;

create or replace function public.report_payment(tariff uuid, service_id uuid, paid_in text, reference_code text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  rates sinvararse_private.tariffs;
  job public.service_requests;
  price numeric;
  factor numeric;
begin
  perform 1 from public.profiles where id = auth.uid() and role = 'client' for update;
  if not found then raise insufficient_privilege; end if;
  if exists (select 1 from sinvararse_private.payments where client_id = auth.uid()
    and reported_at > now() - interval '10 minutes' offset 9) then
    raise exception 'Demasiados reportes';
  end if;
  lock table sinvararse_private.tariffs in share mode;
  select * into rates from sinvararse_private.tariffs order by published_at desc limit 1;
  if not found or tariff is distinct from rates.id or (paid_in <> 'USD' and
    (rates.published_at at time zone 'America/Caracas')::date <> (now() at time zone 'America/Caracas')::date)
    then raise exception 'Actualiza las tasas'; end if;
  if service_id is null then
    if public.is_invitation_admin() then raise insufficient_privilege; end if;
    if exists (select 1 from sinvararse_private.payments where client_id = auth.uid()
      and request_id is null and state = 'confirmed' and reviewed_at + interval '1 year' > now())
      then raise exception 'Suscripción vigente'; end if;
    price := rates.annual;
  else
    select * into job from public.service_requests where id = service_id
      and client_id = auth.uid() and status = 'completed';
    if not found then raise insufficient_privilege; end if;
    price := case job.service_type when 'grua' then rates.grua when 'traslado' then rates.traslado
      when 'mecanico' then rates.mecanico end;
    if rates.commission is null then raise exception 'Comisión pendiente'; end if;
  end if;
  if price is null then raise exception 'Tarifa pendiente'; end if;
  factor := case paid_in when 'USD' then 1 when 'VES' then rates.ves when 'COP' then rates.cop end;
  insert into sinvararse_private.payments
    (tariff_id, client_id, request_id, provider_id, currency, amount, usd, receipt, fee_usd)
  values (rates.id, auth.uid(), service_id, job.provider_id, paid_in, round(price * factor, 2),
    price, btrim(reference_code), case when service_id is not null then round(price * rates.commission / 100, 2) end);
end;
$$;

create or replace function public.review_payment(payment_id uuid, received boolean)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if received is null then raise exception 'Falta la decisión'; end if;
  update sinvararse_private.payments set state = case when received then 'confirmed' else 'rejected' end,
    reviewed_at = now(), reviewed_by = auth.uid()
    where id = payment_id and state = 'pending' and client_id <> auth.uid()
      and ((request_id is null and public.is_invitation_admin()) or provider_id = auth.uid());
  return found;
end;
$$;

create or replace function public.payment_history(administration boolean default false)
returns table (id uuid, service_id uuid, customer text, provider text, currency text, amount text,
  usd text, receipt text, state text, reported_at timestamptz, valid_until timestamptz)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.request_id, c.full_name, s.full_name, p.currency, p.amount::text, p.usd::text,
    p.receipt, p.state, p.reported_at, case when p.request_id is null and p.state = 'confirmed'
      then p.reviewed_at + interval '1 year' end
  from sinvararse_private.payments p
    join public.profiles c on c.id = p.client_id left join public.profiles s on s.id = p.provider_id
  where (administration and public.is_invitation_admin() and p.request_id is null)
     or (not administration and auth.uid() in (p.client_id, p.provider_id))
  order by (p.state = 'pending') desc, p.reported_at desc limit 100;
$$;

create or replace function public.monthly_fees()
returns table (provider_id uuid, provider text, month text, services bigint, total_usd text, due_usd text)
language sql stable security definer set search_path = ''
as $$
  select p.provider_id, s.full_name, to_char(p.reviewed_at at time zone 'America/Caracas','YYYY-MM'),
    count(*), sum(p.usd)::text, coalesce(sum(p.fee_usd) filter(where p.settled_at is null),0)::text
  from sinvararse_private.payments p join public.profiles s on s.id = p.provider_id
  where p.state = 'confirmed' and (p.provider_id = auth.uid() or public.is_invitation_admin())
  group by 1,2,3 order by 3 desc, 2;
$$;

create or replace function public.admin_settle_fees(provider uuid, period text, expected_usd numeric)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare total numeric;
begin
  if not public.is_invitation_admin() then raise insufficient_privilege; end if;
  with settled as (
    update sinvararse_private.payments set settled_at = now()
    where provider_id = provider and state = 'confirmed' and settled_at is null
      and to_char(reviewed_at at time zone 'America/Caracas','YYYY-MM') = period
    returning fee_usd
  ) select sum(fee_usd) into total from settled;
  if total is null or total is distinct from expected_usd then raise exception 'Revisa el saldo actualizado'; end if;
  return true;
end;
$$;

revoke all on function public.current_tariff(),
  public.admin_publish_tariff(uuid,numeric,numeric,numeric,numeric,numeric,numeric,numeric),
  public.report_payment(uuid,uuid,text,text), public.review_payment(uuid,boolean),
  public.payment_history(boolean), public.monthly_fees(), public.admin_settle_fees(uuid,text,numeric)
  from public, anon, authenticated;
grant execute on function public.current_tariff(),
  public.admin_publish_tariff(uuid,numeric,numeric,numeric,numeric,numeric,numeric,numeric),
  public.report_payment(uuid,uuid,text,text), public.review_payment(uuid,boolean),
  public.payment_history(boolean), public.monthly_fees(), public.admin_settle_fees(uuid,text,numeric)
  to authenticated;
commit;
