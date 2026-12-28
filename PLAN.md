# PLAN.md — MVP App de Asistencia Vial (San Cristóbal, Táchira)

## 1. Objetivo del MVP
Aplicación móvil **Android-first** para conectar conductores y ciclistas varados en **San Cristóbal, Táchira (Venezuela)** con proveedores verificados de:
- **Grúa o remolque del vehículo averiado**, sin transporte de pasajeros.
- **Mecánico al sitio**

Tipos de vehículo soportados: `bicicleta`, `moto`, `carro`, `camioneta`, `camion`.

Escalabilidad futura: todo el estado Táchira → resto de Venezuela → iOS.

> **Alcance del MVP (v1):** No incluye pasarela de pagos dentro de la app. Cliente y proveedor acuerdan el pago directo (Pago Móvil, efectivo USD/COP/Bs, Zelle o Binance/USDT).

---

## 2. Stack Técnico (1 solo lenguaje: TypeScript)
- **App móvil:** React Native + **Expo** (TypeScript) — pruebas rápidas en Android con **Expo Go** y compilación `.aab` en la nube con **EAS Build**.
- **Backend y Base de Datos:** **Supabase** (PostgreSQL + PostGIS + Auth + Realtime + Storage).
- **Mapas:** `react-native-maps` (Google Maps) + botón de respaldo que abre Google Maps / Waze / WhatsApp con las coordenadas GPS.
- **Panel Admin Web:** Next.js (TypeScript) conectado al mismo proyecto de Supabase.

---

## 3. Estructura de Carpetas Sugerida (Monorepo simple)
```text
auxilio-vial-tachira/
├── PLAN.md
├── apps/
│   ├── mobile/          # App Android (Expo + TypeScript)
│   └── admin/           # Panel Admin Web (Next.js + TypeScript)
└── supabase/
    ├── migrations/      # Scripts SQL de tablas y políticas RLS
    └── seed.sql         # Datos de prueba para San Cristóbal
```

---

## 4. Base de Datos en Supabase (5 Tablas + Seguridad RLS)

> **Regla crítica de seguridad:** TODAS las tablas deben tener **Row Level Security (RLS)** activado desde el día 1. Nunca exponer la clave `service_role` en la app móvil.

### Tabla 1: `profiles`
- `id` (uuid, PK, referencia a `auth.users.id`)
- `full_name` (text)
- `phone_whatsapp` (text, formato internacional ej. `+58414...`)
- `role` (enum: `client`, `provider`, `admin`)
- `created_at` (timestamptz)
- **RLS:** Cada usuario lee y edita solo su propio perfil. El admin puede leer todos.

### Tabla 2: `provider_profiles`
- `id` (uuid, PK, referencia a `profiles.id`)
- `services` (text[], ej. `['grua', 'mecanico']`)
- `vehicle_types` (text[], ej. `['moto', 'carro', 'camioneta']`)
- `city` (text, default `'San Cristóbal'`)
- `verification_status` (enum: `pending`, `approved`, `rejected`, default `'pending'`)
- `id_document_url` (text, guardado en bucket privado de Storage)
- `is_online` (boolean, default `false`)
- `current_lat` (double precision)
- `current_lng` (double precision)
- `location_updated_at` (timestamptz)
- **RLS:** El proveedor edita su disponibilidad/ubicación pero **NO** puede cambiar `verification_status`. Solo `admin` cambia `verification_status`. Los clientes solo ven proveedores `approved`.

### Tabla 3: `service_requests`
- `id` (uuid, PK)
- `client_id` (uuid, FK → `profiles.id`)
- `provider_id` (uuid, FK → `profiles.id`, nullable)
- `vehicle_type` (enum: `bicicleta`, `moto`, `carro`, `camioneta`, `camion`)
- `service_type`: `grua` o `mecanico` (`traslado` solo para registros históricos).
- `towing_recommended`: al terminar una visita el mecánico puede recomendar grúa. Solo el cliente solicita el segundo servicio.
- `description` (text)
- `photo_url` (text, nullable)
- `pickup_lat` (double precision)
- `pickup_lng` (double precision)
- `pickup_reference` (text, ej. "Av. 19 de Abril frente a...")
- `status` (enum: `open`, `accepted`, `on_the_way`, `arrived`, `completed`, `cancelled`)
- `estimated_price_usd` (numeric, nullable)
- `created_at` (timestamptz)
- `updated_at` (timestamptz)
- **RLS:** El cliente solo crea y ve sus propias solicitudes. Los proveedores `approved` y `is_online = true` pueden ver solicitudes `open` compatibles y actualizar las que aceptaron.

### Tabla 4: `request_events`
- `id` (uuid, PK)
- `request_id` (uuid, FK → `service_requests.id`)
- `actor_id` (uuid, FK → `profiles.id`)
- `status` (text)
- `note` (text, nullable)
- `created_at` (timestamptz)
- **RLS:** Solo el cliente, el proveedor asignado y el admin pueden leer eventos de esa solicitud.

### Tabla 5: `reviews`
- `id` (uuid, PK)
- `request_id` (uuid, FK → `service_requests.id`, unique)
- `client_id` (uuid, FK → `profiles.id`)
- `provider_id` (uuid, FK → `profiles.id`)
- `rating` (int, 1 a 5)
- `comment` (text, nullable)
- `created_at` (timestamptz)
- **RLS:** Solo el cliente de una solicitud `completed` puede insertar una reseña.

---

## 5. Las 6 Pantallas del MVP (App Android)

1. **Login / Registro:** correo + contraseña, nombre y teléfono WhatsApp. Registro abierto para clientes. Afiliación como proveedor solo con invitación de un uso vinculada a la cuenta confirmada, después de entrevista y prueba presencial.
2. **Inicio Cliente (Mapa):** detecta ubicación GPS (con opción de mover el pin manualmente si hay mala señal) y botón principal **"Pedir Auxilio"**.
3. **Formulario de Solicitud:** selecciona tipo de vehículo, tipo de servicio, referencia de dirección, descripción corta y foto opcional.
4. **Seguimiento Cliente:** muestra estado en tiempo real (*Buscando → Aceptado → En camino → En sitio → Completado*), datos del proveedor, botón directo a **WhatsApp / Llamar** y pantalla de calificación al cerrar.
5. **Panel Proveedor (Solicitudes):** interruptor **En línea / Desconectado** + lista de solicitudes abiertas cercanas (si el proveedor está `pending`, muestra aviso *"Tu cuenta está en revisión"*).
6. **Servicio Activo Proveedor:** datos del cliente, botón **"Abrir en Google Maps / Waze"**, botón **WhatsApp** y botones para avanzar estado (*En camino → En sitio → Completado*).

**Panel Admin Web (Next.js — 1 pantalla principal):**
- Acceso exclusivo para la cuenta designada por identificador y correo confirmado. El permiso de afiliación es independiente del rol móvil.
- Buscar al aspirante por correo confirmado, validar la entrevista y la prueba presencial, autorizar servicios y vehículos, generar y anular invitaciones. La vista de solicitudes activas queda para una fase posterior.

---

## 6. Checklist de Seguridad Obligatorio (antes de Google Play)
- [ ] Ninguna clave secreta (`SUPABASE_SERVICE_ROLE_KEY`, API keys privadas) subida a GitHub; todo en `.env` (ignorado en `.gitignore`).
- [ ] RLS activado y probado en las 5 tablas de Supabase.
- [ ] Un proveedor no puede auto-aprobarse (`verification_status` bloqueado en RLS).
- [ ] Un cliente no puede leer solicitudes ni teléfonos de otros clientes.
- [ ] Validación de entradas (tamaño máximo de fotos, coordenadas válidas, estados permitidos).
- [ ] Política de Privacidad publicada en una URL pública (requisito obligatorio de Google Play).

---

## 7. Prompts Listos para tus 2 Cuentas de Devin Max

> **Regla fija para agregar al final de cada prompt:**
> *"Trabaja en una rama nueva y abre un Pull Request pequeño. Al terminar, explícame en español simple qué archivos creaste/modificaste, qué hace cada uno y cómo lo pruebo paso a paso."*

### Semana 1 — Base de datos y proyecto base
- **Cuenta 1 (en Plan mode):**
  > Lee `PLAN.md`. Crea la estructura inicial del proyecto en `apps/mobile` usando Expo + TypeScript con navegación básica y pantalla de Login/Registro conectada a Supabase usando variables de entorno (`.env.example`). No programes todavía las pantallas del mapa ni del proveedor.
- **Cuenta 2:**
  > Lee `PLAN.md`. Crea las migraciones SQL en `supabase/migrations/` con las 5 tablas, índices, políticas estrictas de Row Level Security (RLS) y un archivo `supabase/seed.sql` con datos de prueba en San Cristóbal, Táchira. Explica cómo aplicarlas en mi panel de Supabase.

### Semana 2 — Flujo Cliente y Flujo Proveedor (en paralelo)
- **Cuenta 1 (rama `feature/client-flow`):**
  > Implementa las pantallas 2, 3 y 4 del `PLAN.md` (Mapa cliente con GPS, Formulario de solicitud y Seguimiento en tiempo real con Supabase Realtime + botón de WhatsApp con coordenadas y calificación al finalizar).
- **Cuenta 2 (rama `feature/provider-flow`):**
  > Implementa las pantallas 5 y 6 del `PLAN.md` (Panel proveedor con switch En línea, aviso si está pendiente de verificación, lista de solicitudes abiertas, aceptar servicio y pantalla de Servicio Activo con botón a Google Maps y cambio de estados).

### Semana 3 — Panel Admin + Auditoría de Seguridad
- **Cuenta 1 (rama `feature/admin-panel`):**
  > Crea el panel de afiliación en `apps/admin` (Next.js + TypeScript) con login exclusivo para la cuenta designada, para emitir y anular invitaciones después de la entrevista y la prueba presencial.
- **Cuenta 2 (Auditoría):**
  > Actúa como auditor de seguridad y revisor senior. Revisa todo el repositorio (app móvil, panel admin y políticas RLS de Supabase), lista cualquier vulnerabilidad crítica, fuga de claves o fallo de permisos, y abre un PR corrigiendo los problemas encontrados.

### Semana 4 — Build Android y Google Play
- **Cuenta 1:**
  > Configura `eas.json` y `app.json` en `apps/mobile` para generar el Android App Bundle (`.aab`) con EAS Build, revisa los permisos de ubicación en Android para cumplir con las políticas de Google Play y crea una página estática simple de Política de Privacidad.
