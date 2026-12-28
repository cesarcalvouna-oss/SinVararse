begin;
insert into auth.users(id,email,email_confirmed_at) values
  ('30000000-0000-4000-8000-000000000001','operator@example.invalid',now()),
  ('30000000-0000-4000-8000-000000000002','customer@example.invalid',now()),
  ('30000000-0000-4000-8000-000000000003','mechanic@example.invalid',now());
insert into sinvararse_private.invitation_owner(user_id,confirmed_email)
values ('30000000-0000-4000-8000-000000000001','operator@example.invalid')
on conflict (singleton) do update set user_id = excluded.user_id, confirmed_email = excluded.confirmed_email;

insert into public.service_requests(id,client_id,provider_id,vehicle_type,service_type,description,pickup_lat,pickup_lng,pickup_reference,status)
values ('30000000-0000-4000-8000-000000000004','30000000-0000-4000-8000-000000000002',
 '30000000-0000-4000-8000-000000000003','carro','grua','Prueba',7,-72,'Prueba','completed');

set local role authenticated;
do $$
declare
  owner_id text := '30000000-0000-4000-8000-000000000001';
  customer_id text := '30000000-0000-4000-8000-000000000002';
  mechanic_id text := '30000000-0000-4000-8000-000000000003';
  job uuid := '30000000-0000-4000-8000-000000000004';
  current_id uuid;
  deposit uuid;
  payment uuid;
  initial jsonb;
  period text := to_char(now() at time zone 'America/Caracas','YYYY-MM');
  request_id uuid;
begin
  perform set_config('request.jwt.claim.sub', owner_id, true);
  initial := public.admin_publish_tariff((public.current_tariff()->>'id')::uuid,50.12500000,4000,1,10.25,null,null,10);
  current_id := (initial->>'id')::uuid;
  assert initial->>'ves' = '50.125';
  assert initial->>'today' = initial->>'day';
  begin
    perform public.report_payment(current_id,null,'USD','owner');
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    perform public.admin_publish_tariff(null,1,1,1,1,1,1,1);
    assert false;
  exception when raise_exception then assert sqlerrm like 'Tarifa modificada%'; end;
  perform set_config('request.jwt.claim.sub', customer_id, true);
  assert public.reportable_jobs() @> jsonb_build_array(jsonb_build_object('id', job));
  begin
    perform public.admin_publish_tariff(current_id,1,1,1,1,1,1,1);
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    perform public.report_payment(current_id,gen_random_uuid(),'USD','test');
    assert false;
  exception when insufficient_privilege then null; end;
  perform public.report_payment(current_id,null,'VES','annual');
  perform public.report_payment(current_id,job,'COP','service');
  assert public.reportable_jobs() = '[]'::jsonb;
  select id into strict deposit from public.payment_history() where amount::numeric=50.13;
  select id into strict payment from public.payment_history() where amount::numeric=41000;
  assert not public.review_payment(payment,true);
  assert not public.review_payment(deposit,true);
  assert not exists(select from public.payment_history(true));
  begin
    perform public.admin_settle_fees(mechanic_id::uuid,period,1.03);
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    perform public.report_payment(current_id,job,'USD','duplicate');
    assert false;
  exception when unique_violation then null; end;
  perform set_config('request.jwt.claim.sub',mechanic_id,true);
  assert public.reportable_jobs() = '[]'::jsonb;
  assert not public.review_payment(deposit,true);
  assert public.review_payment(payment,true);
  assert not public.review_payment(payment,true);
  assert (select due_usd::numeric=1.03 from public.monthly_fees());
  perform set_config('request.jwt.claim.sub',owner_id,true);
  assert public.review_payment(deposit,true);
  begin
    perform public.admin_settle_fees(mechanic_id::uuid,period,1);
    assert false;
  exception when raise_exception then assert sqlerrm='Revisa el saldo actualizado'; end;
  assert public.admin_settle_fees(mechanic_id::uuid,period,1.03);
  assert (select due_usd::numeric=0 from public.monthly_fees() where provider_id=mechanic_id::uuid);
  perform set_config('request.jwt.claim.sub',customer_id,true);
  assert (select valid_until > now() from public.payment_history() where id=deposit);
  begin
    perform public.report_payment(current_id,null,'USD','renewal');
    assert false;
  exception when raise_exception then assert sqlerrm='Suscripción vigente'; end;
  for i in 1..4 loop
    insert into public.service_requests(client_id,vehicle_type,service_type,description,pickup_lat,pickup_lng,pickup_reference)
      values(auth.uid(),'moto','grua','test',7,-72,'test') returning id into request_id;
    if i=1 then
      begin
        insert into public.service_requests(client_id,vehicle_type,service_type,description,pickup_lat,pickup_lng,pickup_reference)
          values(auth.uid(),'moto','grua','test',7,-72,'test');
        assert false;
      exception when unique_violation then null; end;
    end if;
    assert public.cancel_open_request(request_id);
  end loop;
  begin
    insert into public.service_requests(client_id,vehicle_type,service_type,description,pickup_lat,pickup_lng,pickup_reference)
      values(auth.uid(),'moto','grua','test',7,-72,'test');
    assert false;
  exception when raise_exception then assert sqlerrm='Demasiadas solicitudes'; end;
end;
$$;
rollback;
