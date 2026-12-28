begin;

-- Cuentas ficticias sin contraseña ni identidad de acceso, solo para desarrollo.
insert into auth.users (id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-4000-8000-000000000101', 'authenticated', 'authenticated', 'cliente1@sinvararse.invalid', '{}',
    '{"full_name":"Cliente Barrio Obrero","role":"client"}', now(), now()),
  ('00000000-0000-4000-8000-000000000102', 'authenticated', 'authenticated', 'cliente2@sinvararse.invalid', '{}',
    '{"full_name":"Cliente La Concordia","role":"client"}', now(), now()),
  ('00000000-0000-4000-8000-000000000201', 'authenticated', 'authenticated', 'proveedor1@sinvararse.invalid', '{}',
    '{"full_name":"Grúas Barrio Obrero","role":"provider"}', now(), now()),
  ('00000000-0000-4000-8000-000000000202', 'authenticated', 'authenticated', 'proveedor2@sinvararse.invalid', '{}',
    '{"full_name":"Remolques La Concordia","role":"provider"}', now(), now()),
  ('00000000-0000-4000-8000-000000000203', 'authenticated', 'authenticated', 'proveedor3@sinvararse.invalid', '{}',
    '{"full_name":"Taller Avenida Carabobo","role":"provider"}', now(), now())
on conflict (id) do nothing;

insert into sinvararse_private.identity_checks (user_id, state)
select id, 'approved' from auth.users where (id, email) in (
  ('00000000-0000-4000-8000-000000000101'::uuid, 'cliente1@sinvararse.invalid'),
  ('00000000-0000-4000-8000-000000000102'::uuid, 'cliente2@sinvararse.invalid'),
  ('00000000-0000-4000-8000-000000000201'::uuid, 'proveedor1@sinvararse.invalid'),
  ('00000000-0000-4000-8000-000000000202'::uuid, 'proveedor2@sinvararse.invalid')
) on conflict (user_id) do nothing;

-- Solo las cuentas ficticias del seed reciben este rol sin una invitación.
update public.profiles p set role = 'provider'
from auth.users u
where p.id = u.id and (u.id, u.email) in (
  ('00000000-0000-4000-8000-000000000201'::uuid, 'proveedor1@sinvararse.invalid'),
  ('00000000-0000-4000-8000-000000000202'::uuid, 'proveedor2@sinvararse.invalid'),
  ('00000000-0000-4000-8000-000000000203'::uuid, 'proveedor3@sinvararse.invalid')
);

insert into public.provider_profiles (id)
select id from public.profiles where role = 'provider' and id in (
  '00000000-0000-4000-8000-000000000201',
  '00000000-0000-4000-8000-000000000202',
  '00000000-0000-4000-8000-000000000203'
)
on conflict (id) do nothing;

update public.provider_profiles as p
set services = datos.services, vehicle_types = datos.vehicle_types,
  verification_status = datos.verification_status::public.verification_status,
  is_online = datos.is_online, current_lat = datos.lat, current_lng = datos.lng,
  location_updated_at = now()
from (values
  ('00000000-0000-4000-8000-000000000201'::uuid, array['grua', 'mecanico'], array['moto', 'carro', 'camioneta'], 'approved', true, 7.7724, -72.2195),
  ('00000000-0000-4000-8000-000000000202'::uuid, array['grua'], array['bicicleta', 'moto'], 'approved', false, 7.7525, -72.2240),
  ('00000000-0000-4000-8000-000000000203'::uuid, array['mecanico'], array['moto', 'carro'], 'pending', false, 7.7682, -72.2264)
) as datos(id, services, vehicle_types, verification_status, is_online, lat, lng)
where p.id = datos.id and p.location_updated_at is null;

insert into public.service_requests (
  id, client_id, provider_id, vehicle_type, service_type, description, pickup_lat, pickup_lng,
  pickup_reference, status, estimated_price_usd
)
values
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000101', null,
    'carro', 'grua', 'El carro no enciende.', 7.7704, -72.2179, 'Av. 19 de Abril, cerca de Barrio Obrero', 'open', null),
  ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000102', null,
    'bicicleta', 'grua', 'Se rompió la cadena.', 7.7530, -72.2234, 'Sector La Concordia', 'open', null),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000201',
    'moto', 'mecanico', 'La moto se apagó en marcha.', 7.7688, -72.2257, 'Av. Carabobo', 'completed', 18.00)
on conflict (id) do nothing;

insert into public.request_events (id, request_id, actor_id, status, note)
values
  ('00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000101',
    'open', 'Solicitud de grúa registrada.'),
  ('00000000-0000-4000-8000-000000000402', '00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000201',
    'completed', 'La moto vuelve a encender.')
on conflict (id) do nothing;

insert into public.reviews (id, request_id, client_id, provider_id, rating, comment)
values
  ('00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000303',
    '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000201', 5, 'Llegó rápido y explicó la falla.')
on conflict (request_id) do nothing;

commit;
