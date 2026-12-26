-- SOLO en SQL Editor. Escribe el correo de tu cuenta administrativa confirmada.
-- NO uses el correo de un proveedor ni el de un cliente que deba pedir auxilio.
do $$
declare
  correo text := 'CAMBIA-ESTE-CORREO@ejemplo.invalid';
  cuenta uuid;
begin
  if correo like '%.invalid' then
    raise exception 'Falta indicar tu correo de administrador';
  end if;
  select p.id into strict cuenta from public.profiles p join auth.users u on u.id = p.id
  where lower(u.email) = lower(btrim(correo)) and u.email_confirmed_at is not null
    and p.role in ('client', 'admin')
    and not exists (select 1 from public.provider_profiles pp where pp.id = p.id)
    and not exists (select 1 from public.service_requests r where r.client_id = p.id
      and r.status not in ('completed', 'cancelled'))
  for update of p;
  update public.profiles set role = 'admin' where id = cuenta;
  delete from sinvararse_private.provider_invitations where user_id = cuenta and redeemed_at is null;
exception when no_data_found or too_many_rows then
  raise exception 'Usa una cuenta confirmada, sin solicitudes activas ni perfil de proveedor';
end;
$$;

select 'OK: administrador habilitado' as resultado;
