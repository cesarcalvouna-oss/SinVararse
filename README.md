# SinVararse

## Preparar Supabase

1. Abre tu proyecto de desarrollo en Supabase. En **SQL Editor → New query**, pega [la migración inicial](supabase/migrations/20260101000000_init_schema.sql) y pulsa **Run**. Después, ejecuta [la migración del flujo cliente](supabase/migrations/20260102000000_client_flow.sql) en otra consulta. Si ya aplicaste la inicial, ejecuta solo la del flujo cliente.
2. Si quieres datos de ejemplo, abre otra consulta, pega [`supabase/seed.sql`](supabase/seed.sql) y pulsa **Run**. Puedes ejecutarla de nuevo sin duplicar los datos. No uses este paso en producción.
3. En **Table Editor → public** verás las cinco tablas. Los datos de prueba no incluyen cuentas con contraseña: regístrate desde la app para probar el acceso.
4. Copia la **Project URL** y la clave pública **anon** (o **publishable**) desde **Connect** o los ajustes del proyecto. No uses `service_role` ni una clave secreta.

## Probar en Android con Expo Go

1. Instala **Expo Go** desde Google Play. En tu computadora usa Node.js 24 LTS y ejecuta:

   ```sh
   cd apps/mobile
   npm ci
   cp .env.example .env
   ```

2. Abre `apps/mobile/.env`, pon la URL en `EXPO_PUBLIC_SUPABASE_URL` y la clave pública en `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
3. Ejecuta `npm start`. Conecta la computadora y el celular a la misma red y escanea el QR desde Expo Go.
4. Toca **Regístrate**. Usa tu correo y escribe el WhatsApp en formato internacional (por ejemplo, con prefijo `+58`). Si Supabase envía un correo de confirmación, abre el enlace y vuelve a Expo Go a iniciar sesión. El enlace confirma la cuenta; no tiene que abrir la app. Configura el **Site URL** de Supabase si quieres que el enlace termine en una página válida.
5. En **Inicio** comprueba el nombre, el correo y el rol. Pulsa **Cerrar sesión** y vuelve a entrar. Si elegiste **Proveedor**, en Supabase verás que tu perfil de proveedor empieza en `pending`.

6. Con una cuenta **Cliente**, acepta el permiso de ubicación o marca tu posición en el mapa. Toca **Pedir Auxilio**, completa los datos y envía la solicitud. La foto es opcional (máximo 5 MB). Si falla la subida, puedes enviarla sin foto.
7. La pantalla **Seguimiento** muestra los cambios en vivo. Al asignarse un proveedor aprobado, verás sus datos de contacto si los registró. Cuando el servicio esté completado, podrás calificarlo una vez.

La segunda migración habilita Realtime para las solicitudes y prepara el bucket privado `request-photos`. Esta versión todavía no incluye el panel de proveedor ni la carga de documentos de identidad.
