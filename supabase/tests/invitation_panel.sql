begin;
insert into auth.users (id, email, email_confirmed_at) values
  ('20000000-0000-4000-8000-000000000001', 'admin@prueba.invalid', now()),
  ('20000000-0000-4000-8000-000000000002', 'aspirante@prueba.invalid', now());
insert into sinvararse_private.invitation_owner (user_id, confirmed_email)
values ('20000000-0000-4000-8000-000000000001', 'admin@prueba.invalid')
on conflict (singleton) do update set user_id = excluded.user_id, confirmed_email = excluded.confirmed_email;

insert into sinvararse_private.identity_checks (user_id,state) values
  ('20000000-0000-4000-8000-000000000002','approved');

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
do $$
begin
  assert not public.is_invitation_admin();
  begin
    perform public.admin_provider_candidate('aspirante@prueba.invalid');
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    perform public.admin_recent_invitations();
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    perform public.admin_issue_invitation(auth.uid(), 'aspirante@prueba.invalid', '{grua}', '{carro}', true, true);
    assert false;
  exception when insufficient_privilege then null; end;
  begin
    perform public.admin_revoke_invitation(auth.uid(), now());
    assert false;
  exception when insufficient_privilege then null; end;
end;
$$;

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
do $$
declare
  candidate uuid := '20000000-0000-4000-8000-000000000002';
  mail text := 'aspirante@prueba.invalid';
  sent timestamptz;
begin
  assert public.is_invitation_admin();
  assert not public.is_admin();
  assert not exists (select 1 from public.admin_provider_candidate('admin@prueba.invalid'));
  begin
    perform public.admin_issue_invitation(auth.uid(), 'admin@prueba.invalid', '{grua}', '{carro}', true, true);
    assert false;
  exception when insufficient_privilege then null; end;
  assert (select id = candidate and not has_invitation from public.admin_provider_candidate(mail));
  begin
    perform public.admin_issue_invitation(candidate, mail, '{grua}', '{carro}', false, true);
    assert false;
  exception when raise_exception then null; end;
  begin
    perform public.admin_issue_invitation(candidate, mail, '{grua}', '{carro}', true, null);
    assert false;
  exception when raise_exception then null; end;
  begin
    perform public.admin_issue_invitation(gen_random_uuid(), mail, '{grua}', '{carro}', true, true);
    assert false;
  exception when raise_exception then null; end;
  perform set_config('test.revoked', public.admin_issue_invitation(candidate, mail, '{grua}', '{carro}', true, true), true);
  assert (select has_invitation from public.admin_provider_candidate(mail));
  select issued_at into strict sent from public.admin_recent_invitations() where id = candidate and status = 'active';
  assert not public.admin_revoke_invitation(candidate, sent - interval '1 second');
  assert public.admin_revoke_invitation(candidate, sent);
  assert not (select has_invitation from public.admin_provider_candidate(mail));
  perform set_config('test.panel', public.admin_issue_invitation(candidate, mail, '{grua}', '{carro}', true, true), true);
end;
$$;

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
do $$
begin
  assert public.redeem_provider_invitation(current_setting('test.revoked')) = 'invalid';
  assert public.redeem_provider_invitation(current_setting('test.panel')) = 'activated';
end;
$$;

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
do $$
begin
  assert (select status = 'used' from public.admin_recent_invitations() where email = 'aspirante@prueba.invalid');
  assert not exists (select 1 from public.admin_provider_candidate('aspirante@prueba.invalid'));
end;
$$;
reset role;
-- Una invitación externa no evita la revisión de identidad.
do $$
begin
  perform set_config('test.external', sinvararse_private.invitar_proveedor(
    'admin@prueba.invalid', '{grua}', '{carro}'), true);
end;
$$;
set local role authenticated;
do $$
begin
  assert public.is_invitation_admin();
  begin
    perform public.redeem_provider_invitation(current_setting('test.external'));
    assert false;
  exception when insufficient_privilege then null; end;
  assert (select role='client' from public.profiles where id=auth.uid());
end;
$$;
reset role;
update public.profiles set role = 'admin' where id = auth.uid();
update auth.users set email = 'otro@prueba.invalid' where id = auth.uid();
set local role authenticated;
do $$
begin
  assert public.is_admin();
  assert not public.is_invitation_admin();
end;
$$;
rollback;
