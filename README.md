# SinVararse

## Preparar Supabase

Las migraciones se ejecutan al configurar el proyecto, **no cada vez que inicias la app**.
Si ya las ejecutaste o viste `already exists` (42710 o 42723), abre una consulta nueva y ejecuta
[`supabase/verificar.sql`](supabase/verificar.sql). Solo comprueba la configuración, sin modificar datos.
Si las seis filas dicen **OK**, pasa al paso 4. Si aparece **REVISAR**, usa las versiones actuales
del paso 1 en orden y vuelve a comprobar. Puedes repetirlas sobre la instalación de SinVararse:
conservan las filas y vuelven a aplicar las funciones, permisos y políticas de la app.
Si personalizaste esos permisos o políticas, compara los cambios antes de ejecutar.
Si **Seguimiento en tiempo real** sigue en **REVISAR**, comprueba que la publicación
`supabase_realtime` incluya los cambios `UPDATE`. Los scripts no cambian esa opción global.

1. Abre tu proyecto de desarrollo en Supabase. En **SQL Editor → New query**, ejecuta en orden [la migración inicial](supabase/migrations/20260101000000_init_schema.sql), [la del flujo cliente](supabase/migrations/20260102000000_client_flow.sql) y [la del flujo proveedor](supabase/migrations/20260103000000_provider_flow.sql). Ejecuta cada archivo en una consulta separada y omite las migraciones ya aplicadas.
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

8. Para probar como **Proveedor**, registra otra cuenta. Verás **Tu cuenta está en revisión**. En el proyecto de desarrollo, abre **Table Editor → provider_profiles**, identifica su fila y pon `verification_status` en `approved`. Configura un servicio y un vehículo que coincidan con una solicitud de la cuenta cliente (por ejemplo, `grua` y `carro`).
9. En el panel del proveedor, desliza para actualizar y activa **En línea**. Acepta la solicitud y avanza por **En camino → En sitio → Completado**. La cuenta cliente puede ver el progreso desde **Seguimiento**.

El flujo cliente habilita Realtime para las solicitudes y prepara el bucket privado `request-photos`. El flujo proveedor registra los cambios de estado en `request_events`. Todavía no hay panel web de administración ni carga de documentos de identidad.
