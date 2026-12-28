begin;
insert into auth.users (id,email,email_confirmed_at) values
  ('40000000-0000-4000-8000-000000000001','admin@example.invalid',now()),
  ('40000000-0000-4000-8000-000000000002','light@example.invalid',now()),
  ('40000000-0000-4000-8000-000000000003','crane@example.invalid',now()),
  ('40000000-0000-4000-8000-000000000004','driver@example.invalid',now());
insert into sinvararse_private.invitation_owner(user_id,confirmed_email)
values ('40000000-0000-4000-8000-000000000001','admin@example.invalid')
on conflict (singleton) do update set user_id=excluded.user_id,confirmed_email=excluded.confirmed_email;

insert into sinvararse_private.identity_checks (user_id,state) values
  ('40000000-0000-4000-8000-000000000002','approved'),
  ('40000000-0000-4000-8000-000000000003','approved'),
  ('40000000-0000-4000-8000-000000000004','approved');

set local role authenticated;
do $$
declare
  admin_id text := '40000000-0000-4000-8000-000000000001';
  light uuid := '40000000-0000-4000-8000-000000000002';
  crane uuid := '40000000-0000-4000-8000-000000000003';
  driver uuid := '40000000-0000-4000-8000-000000000004';
  light_code text;
  crane_code text;
  job uuid;
  wheel text;
begin
  perform set_config('request.jwt.claim.sub',admin_id,true);
  perform public.admin_issue_crane_invitation(light,'light@example.invalid','{grua}','{carro}',true,true);
  light_code := public.admin_issue_invitation(light,'light@example.invalid','{grua,mecanico}','{carro,camion}',true,true);
  crane_code := public.admin_issue_crane_invitation(crane,'crane@example.invalid','{grua}','{carro,camion}',true,true);
  perform set_config('request.jwt.claim.sub',light::text,true);
  assert public.redeem_provider_invitation(light_code)='activated';
  update public.provider_profiles set is_online=true where id=light;
  perform set_config('request.jwt.claim.sub',crane::text,true);
  assert public.redeem_provider_invitation(crane_code)='activated';
  update public.provider_profiles set is_online=true where id=crane;
  perform set_config('request.jwt.claim.sub',driver::text,true);
  begin
    insert into public.service_requests(client_id,vehicle_type,service_type,description,pickup_lat,pickup_lng,pickup_reference)
    values(driver,'carro','traslado','test',7,-72,'test');
    assert false;
  exception when insufficient_privilege then null; end;
  foreach wheel in array array['free','blocked','unknown','truck'] loop
    insert into public.service_requests(client_id,vehicle_type,service_type,description,pickup_lat,pickup_lng,pickup_reference,wheels)
    values(driver,(case when wheel='truck' then 'camion' else 'carro' end)::public.vehicle_type,
      'grua','test',7,-72,'test',case when wheel='truck' then 'free' else wheel end) returning id into job;
    assert (select needs_crane = (wheel <> 'free') from public.service_requests where id=job);
    perform set_config('request.jwt.claim.sub',light::text,true);
    assert exists(select from public.service_requests where id=job) = (wheel='free');
    if wheel <> 'free' then
      update public.service_requests set provider_id=light,status='accepted' where id=job;
      assert not found;
    end if;
    perform set_config('request.jwt.claim.sub',crane::text,true);
    assert exists(select from public.service_requests where id=job);
    perform set_config('request.jwt.claim.sub',driver::text,true);
    assert public.cancel_open_request(job);
  end loop;
  insert into public.service_requests(client_id,vehicle_type,service_type,description,pickup_lat,pickup_lng,pickup_reference)
    values(driver,'carro','mecanico','test',7,-72,'test') returning id into job;
  perform set_config('request.jwt.claim.sub',light::text,true);
  update public.service_requests set provider_id=light,status='accepted' where id=job;
  begin
    update public.service_requests set status='on_the_way',towing_recommended=true where id=job;
    assert false;
  exception when insufficient_privilege then null; end;
  update public.service_requests set status='on_the_way' where id=job;
  update public.service_requests set status='arrived' where id=job;
  update public.service_requests set status='completed',towing_recommended=true where id=job;
  perform set_config('request.jwt.claim.sub',driver::text,true);
  assert (select towing_recommended from public.service_requests where id=job);
  assert not exists(select from public.service_requests where client_id=driver and status='open');
end;
$$;
rollback;
