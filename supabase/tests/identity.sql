begin;
insert into auth.users (id, email, email_confirmed_at,raw_user_meta_data) values
 ('50000000-0000-4000-8000-000000000001','admin@example.invalid',now(),'{"full_name":"Operador"}'),
 ('50000000-0000-4000-8000-000000000002','client@example.invalid',now(),'{"full_name":"Cliente"}'),
 ('50000000-0000-4000-8000-000000000003','other@example.invalid',now(),'{"full_name":"Otro"}');
insert into sinvararse_private.invitation_owner(user_id,confirmed_email)
values ('50000000-0000-4000-8000-000000000001','admin@example.invalid')
on conflict (singleton) do update set user_id=excluded.user_id,confirmed_email=excluded.confirmed_email;

set local role authenticated;
do $$
declare
  owner_id text := '50000000-0000-4000-8000-000000000001';
  client_id text := '50000000-0000-4000-8000-000000000002';
  other_id text := '50000000-0000-4000-8000-000000000003';
  a text := encode(decode('ffd8ff'||repeat('01',1100),'hex'),'base64');
  b text := encode(decode('ffd8ff'||repeat('02',1100),'hex'),'base64');
  review_id uuid;
begin
  assert not has_function_privilege('anon','public.inspect_identity(uuid)','execute');
  assert not has_schema_privilege('authenticated','sinvararse_private','usage');
  perform set_config('request.jwt.claim.sub',client_id,true);
  assert public.my_identity()='missing';
  perform public.save_avatar(a);
  assert public.my_avatar()=replace(a,E'\n','');
  begin
    perform public.submit_identity(a,b,false);
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    perform public.submit_identity(a,a,true);
    assert false;
  exception when check_violation then null; end;
  perform public.submit_identity(a,b,true);
  assert public.my_identity()='pending';
  assert not exists(select from public.identity_queue());
  begin
    insert into public.service_requests(client_id,vehicle_type,service_type,description,pickup_lat,pickup_lng,pickup_reference)
    values(auth.uid(),'carro','mecanico','test',7,-72,'test');
    assert false;
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',owner_id,true);
  assert public.my_identity()='operator';
  select ticket into strict review_id from public.identity_queue() where full_name='Cliente';
  assert public.inspect_identity(review_id)->>'portrait'=replace(b,E'\n','');
  perform set_config('request.jwt.claim.sub',other_id,true);
  assert public.my_avatar() is null and public.inspect_identity(review_id) is null;
  perform public.submit_identity(a,b,true);
  perform public.withdraw_identity();
  assert public.my_identity()='withdrawn';
  perform set_config('request.jwt.claim.sub',client_id,true);
  begin
    perform public.decide_identity(review_id,true);
    assert false;
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',owner_id,true);
  perform public.decide_identity(review_id,true);
  assert public.inspect_identity(review_id) is null;
  begin
    perform public.decide_identity(review_id,false);
    assert false;
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',client_id,true);
  assert public.my_identity()='approved';
  begin
    update public.profiles set full_name='Otro' where id=auth.uid();
    assert false;
  exception when insufficient_privilege then null; end;
  insert into public.service_requests(client_id,vehicle_type,service_type,description,pickup_lat,pickup_lng,pickup_reference)
  values(auth.uid(),'carro','mecanico','test',7,-72,'test');
  assert public.my_activity()->>'total'='1';
  perform set_config('request.jwt.claim.sub',other_id,true);
  assert public.my_activity()->>'total'='0';
end;
$$;
reset role;
do $$ begin
  assert not exists (select from sinvararse_private.identity_checks where user_id::text like '50000000-%'
    and (selfie is not null or document is not null));
end; $$;
rollback;
