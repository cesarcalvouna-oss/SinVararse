-- SOLO después de verificar la identidad, la entrevista y la prueba presencial.
-- Confirma con la persona el correo de su cuenta. Reemplaza los tres datos.
-- Servicios: grua, traslado, mecanico. Vehículos: bicicleta, moto, carro, camioneta, camion.
-- Cada servicio se autoriza para TODOS los vehículos que elijas.
select sinvararse_private.invitar_proveedor(
  'correo-confirmado@ejemplo.invalid',
  array['grua']::public.service_type[],
  array['carro', 'camioneta']::public.vehicle_type[]
) as codigo_personal;
-- Entrega el resultado en privado. Vence en 48 horas. Repetir anula el código anterior.
