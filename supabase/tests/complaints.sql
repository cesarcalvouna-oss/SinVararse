begin;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('60000000-0000-4000-8000-000000000001','box-admin@example.invalid',now(),'{"full_name":"Operador"}'),
 ('60000000-0000-4000-8000-000000000002','box-client@example.invalid',now(),'{"full_name":"Cliente"}'),
 ('60000000-0000-4000-8000-000000000003','box-other@example.invalid',now(),'{"full_name":"Otro"}');
insert into sinvararse_private.invitation_owner(user_id,confirmed_email)
values ('60000000-0000-4000-8000-000000000001','box-admin@example.invalid')
on conflict (singleton) do update set user_id=excluded.user_id,confirmed_email=excluded.confirmed_email;
insert into public.service_requests(id,client_id,vehicle_type,service_type,description,pickup_lat,pickup_lng,pickup_reference)
values('60000000-0000-4000-8000-000000000004','60000000-0000-4000-8000-000000000002','carro','mecanico','test',7,-72,'test');
set local role authenticated;
do $$
declare
  job uuid := '60000000-0000-4000-8000-000000000004';
  ticket_id uuid;
begin
  assert not has_function_privilege('anon','public.complaint_inbox(boolean,integer)','execute');
  assert not has_function_privilege('anon','public.send_complaint(text,uuid)','execute');
  perform set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000003',true);
  begin
    perform public.send_complaint('Servicio de otra cuenta',job);
    assert false;
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000002',true);
  begin
    perform public.send_complaint('   corto   ');
    assert false;
  exception when invalid_parameter_value then null; end;
  ticket_id := public.send_complaint('Mi reclamo de prueba',job);
  for n in 1..4 loop perform public.send_complaint('Reclamo general '||n); end loop;
  begin
    perform public.send_complaint('Reclamo excedente');
    assert false;
  exception when sqlstate 'PT429' then null; end;
  assert public.unread_complaints()=0 and not exists(select from public.complaint_inbox(true));
  begin
    perform public.mark_complaint(ticket_id,true);
    assert false;
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000001',true);
  assert public.unread_complaints()>=5;
  assert exists(select from public.complaint_inbox(true) where ticket=ticket_id and service_id=job and body='Mi reclamo de prueba');
  perform public.mark_complaint(ticket_id,true);
  assert exists(select from public.complaint_inbox(false) where ticket=ticket_id);
  perform public.mark_complaint(ticket_id,false);
  assert exists(select from public.complaint_inbox(true) where ticket=ticket_id);
end;
$$;
rollback;
