-- Solo en desarrollo, después de las migraciones. Los cambios se revierten al final.
begin;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('10000000-0000-4000-8000-000000000001', 'a@prueba.invalid', now(), '{"role":"provider"}'),
  ('10000000-0000-4000-8000-000000000002', 'b@prueba.invalid', now(), '{"role":"admin"}'),
  ('10000000-0000-4000-8000-000000000003', 'c@prueba.invalid', null, '{}');

do $$
begin
  assert (select count(*) = 3 from public.profiles where id::text like '10000000-0000-4000-8000-00000000000_'
    and role = 'client');
  assert not exists (select 1 from public.provider_profiles where id = '10000000-0000-4000-8000-000000000001');
  assert not has_schema_privilege('authenticated', 'sinvararse_private', 'usage');
  assert not has_function_privilege('anon', 'public.redeem_provider_invitation(text)', 'execute');
  assert not has_column_privilege('authenticated', 'public.profiles', 'role', 'update');
  assert not has_column_privilege('authenticated', 'public.provider_profiles', 'verification_status', 'update');
  assert not has_table_privilege('authenticated', 'public.provider_profiles', 'insert');
  begin
    perform sinvararse_private.invitar_proveedor('c@prueba.invalid', '{grua}', '{carro}');
    assert false, 'No se debe invitar a una cuenta sin confirmar';
  exception when raise_exception then null; end;
  perform set_config('test.original', sinvararse_private.invitar_proveedor('a@prueba.invalid', '{grua}', '{moto}'), true);
  perform set_config('test.code', sinvararse_private.invitar_proveedor('A@prueba.invalid', '{mecanico}', '{carro}'), true);
  perform set_config('test.expired', sinvararse_private.invitar_proveedor('b@prueba.invalid', '{grua}', '{moto}'), true);
  update sinvararse_private.provider_invitations set expires_at = now() - interval '1 minute'
    where user_id = '10000000-0000-4000-8000-000000000002';
end;
$$;

insert into sinvararse_private.identity_checks (user_id,state) values
  ('10000000-0000-4000-8000-000000000001','approved'),
  ('10000000-0000-4000-8000-000000000002','approved');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
do $$
begin
  assert public.redeem_provider_invitation(current_setting('test.code')) = 'invalid';
  assert public.redeem_provider_invitation(current_setting('test.expired')) = 'invalid';
end;
$$;

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
do $$
begin
  assert public.redeem_provider_invitation(current_setting('test.original')) = 'invalid';
  assert public.redeem_provider_invitation('incorrecto') = 'invalid';
  assert (select role = 'client' from public.profiles where id = auth.uid());
  insert into public.service_requests (client_id, vehicle_type, service_type, description, pickup_lat, pickup_lng, pickup_reference)
    values (auth.uid(), 'moto', 'grua', 'Prueba', 7.77, -72.22, 'Prueba');
  assert public.redeem_provider_invitation(current_setting('test.code')) = 'active_request';
end;
$$;

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
do $$
declare
  request_id uuid;
begin
  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
  select id into strict request_id from public.service_requests where client_id = auth.uid();
  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
  assert not public.cancel_open_request(request_id);
  perform set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
  assert public.cancel_open_request(request_id);
  assert not public.cancel_open_request(request_id);
end;
$$;
do $$
begin
  assert public.redeem_provider_invitation(current_setting('test.code')) = 'activated';
  assert public.redeem_provider_invitation(current_setting('test.code')) = 'invalid';
  assert (select role = 'provider' from public.profiles where id = auth.uid());
  assert (select verification_status = 'approved' and not is_online and services = '{mecanico}'
    and vehicle_types = '{carro}' from public.provider_profiles where id = auth.uid());
  update public.provider_profiles set is_online = true where id = auth.uid();
  assert found;
end;
$$;

reset role;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
update public.profiles set role = 'provider' where id = auth.uid();
insert into public.provider_profiles (id) values (auth.uid());
do $$
begin
  perform set_config('test.legacy', sinvararse_private.invitar_proveedor('b@prueba.invalid', '{grua}', '{moto}'), true);
end;
$$;
set local role authenticated;
do $$
begin
  begin
    update public.provider_profiles set is_online = true where id = auth.uid();
    assert false, 'Un proveedor pendiente no puede conectarse';
  exception when check_violation then null; end;
  assert public.redeem_provider_invitation(current_setting('test.legacy')) = 'activated';
  assert (select verification_status = 'approved' and not is_online from public.provider_profiles where id = auth.uid());
end;
$$;

rollback;
