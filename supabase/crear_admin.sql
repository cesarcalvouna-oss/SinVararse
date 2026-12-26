-- SOLO en SQL Editor. Designa una sola cuenta confirmada para el panel.
-- Reemplaza el acceso anterior, sin cambiar el rol móvil ni otorgar permisos globales.
do $$
declare
  correo text := 'CAMBIA-ESTE-CORREO@ejemplo.invalid';
  cuenta uuid;
begin
  if correo like '%.invalid' then
    raise exception 'Falta indicar tu correo de administrador';
  end if;
  select u.id into strict cuenta from auth.users u
    where lower(u.email) = lower(btrim(correo)) and u.email_confirmed_at is not null
    for share;
  insert into sinvararse_private.invitation_owner (user_id, confirmed_email)
  values (cuenta, lower(btrim(correo)))
  on conflict (singleton) do update set user_id = excluded.user_id, confirmed_email = excluded.confirmed_email;
exception when no_data_found or too_many_rows then
  raise exception 'Registra y confirma primero el correo en SinVararse';
end;
$$;

select 'OK: administrador habilitado' as resultado;
