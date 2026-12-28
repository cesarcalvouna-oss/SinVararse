begin;

-- A provider can be the payer on an older job, not its reviewer.
create or replace function public.my_payment_history()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(h) || jsonb_build_object('can_review',
    p.state = 'pending' and p.provider_id = auth.uid() and p.client_id <> auth.uid())
    order by (h.state = 'pending') desc, h.reported_at desc), '[]'::jsonb)
  from public.payment_history(false) h join sinvararse_private.payments p on p.id = h.id;
$$;
revoke all on function public.my_payment_history() from public, anon, authenticated;
grant execute on function public.my_payment_history() to authenticated;

create or replace function public.report_payment(tariff uuid, service_id uuid, paid_in text, reference_code text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  rates sinvararse_private.tariffs;
  job public.service_requests;
  price numeric;
  factor numeric;
begin
  perform 1 from public.profiles where id = auth.uid()
    and (role = 'client' or (role = 'provider' and service_id is not null)) for update;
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
      and client_id = auth.uid() and provider_id <> auth.uid() and status = 'completed';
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
revoke all on function public.report_payment(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.report_payment(uuid,uuid,text,text) to authenticated;
commit;
