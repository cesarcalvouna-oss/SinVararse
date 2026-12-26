# SinVararse

## Preparar Supabase

Las migraciones se ejecutan al configurar el proyecto, **no cada vez que inicias la app**.
Si ya las ejecutaste o viste `already exists` (42710 o 42723), abre una consulta nueva y ejecuta
[`supabase/verificar.sql`](supabase/verificar.sql). Solo comprueba la configuración, sin modificar datos.
Si las ocho filas dicen **OK**, pasa al paso 4. Si aparece **REVISAR**, usa las versiones actuales
del paso 1 en orden y vuelve a comprobar. Puedes repetirlas sobre la instalación de SinVararse:
conservan las filas y vuelven a aplicar las funciones, permisos y políticas de la app.
Si personalizaste esos permisos o políticas, compara los cambios antes de ejecutar.
Si **Seguimiento en tiempo real** sigue en **REVISAR**, comprueba que la publicación
`supabase_realtime` incluya los cambios `UPDATE`. Los scripts no cambian esa opción global.

1. Abre tu proyecto de desarrollo en Supabase. En **SQL Editor → New query**, ejecuta en orden [la migración inicial](supabase/migrations/20260101000000_init_schema.sql), [cliente](supabase/migrations/20260102000000_client_flow.sql), [proveedor](supabase/migrations/20260103000000_provider_flow.sql), [invitaciones](supabase/migrations/20260104000000_provider_invitations.sql), [solicitudes y afiliación](supabase/migrations/20260106000000_request_affiliation.sql) y [panel exclusivo](supabase/migrations/20260107000000_exclusive_invitation_panel.sql). Ejecuta cada archivo en una consulta separada y omite las migraciones ya aplicadas. La 07 sustituye al panel piloto de la 05: incluso si instalaste la 05, aplica la 07 y designa al titular del panel siguiendo las instrucciones de abajo.
2. Si quieres datos de ejemplo, abre otra consulta, pega [`supabase/seed.sql`](supabase/seed.sql) y pulsa **Run**. Puedes ejecutarla de nuevo sin duplicar los datos. No uses este paso en producción.
3. En **Table Editor → public** verás las cinco tablas. Los datos de prueba no incluyen cuentas con contraseña: regístrate desde la app para probar el acceso.
4. Copia la **Project URL** y la clave pública **publishable** desde **Connect** o los ajustes del proyecto. No uses `service_role` ni una clave secreta. Activa la confirmación de correo en Auth.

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
5. Todas las altas públicas empiezan como **Cliente** sin código. En **Inicio** comprueba el mapa. Pulsa **Cerrar sesión** y vuelve a entrar.

6. Con una cuenta **Cliente**, acepta el permiso de ubicación o marca tu posición en el mapa. Toca **Pedir Auxilio**, completa los datos y envía la solicitud. La foto es opcional (máximo 5 MB). Si falla la subida, puedes enviarla sin foto.
7. La pantalla **Seguimiento** muestra los cambios en vivo. Al asignarse un proveedor aprobado, verás sus datos de contacto si los registró. Cuando el servicio esté completado, podrás calificarlo una vez.

8. Para probar como **Proveedor**, registra y confirma otra cuenta. Sigue el proceso de afiliación de abajo. Usa un servicio y un vehículo compatibles con la solicitud de tu cliente.
9. En el panel del proveedor, desliza para actualizar y activa **En línea**. Acepta la solicitud y avanza por **En camino → En sitio → Completado**. La cuenta cliente puede ver el progreso desde **Seguimiento**.

Si Expo Go muestra `Failed to download remote update`, comprueba que Metro sigue activo y escanea su QR actual. Para evitar cortes del túnel usa `npm start` en la misma red local. Para probar sin herramientas de desarrollo y con una descarga más ligera, usa `npm run pilot`. Expo Go no es una instalación independiente.

## Panel de afiliación

1. Usa una cuenta de SinVararse con correo confirmado. En SQL Editor ejecuta [`supabase/crear_admin.sql`](supabase/crear_admin.sql) reemplazando el correo de ejemplo por el de esa cuenta. Solo esa cuenta puede operar el panel. El permiso exige que coincidan el identificador de usuario y el correo confirmado. No cambia el rol móvil ni da acceso global. Repetir el paso para otra cuenta sustituye al titular anterior.
2. Para ejecutar el panel localmente usa Node.js 24, entra en `apps/admin` y ejecuta `npm ci`. Configura `EXPO_PUBLIC_SUPABASE_URL` (HTTPS) y `EXPO_PUBLIC_SUPABASE_ANON_KEY` (clave `sb_publishable_…`) del mismo proyecto en el entorno o en `.env.local`. Ejecuta `npm run build` y `npm start`. Abre `http://localhost:3000`. En un servidor remoto usa HTTPS.
3. Entra con la cuenta administrativa. La sesión del panel se guarda solo en memoria. Al recargar deberás iniciar sesión de nuevo.
4. Verifica en persona la identidad y el correo confirmado del aspirante. Tras la entrevista y la prueba práctica, busca la cuenta, elige **únicamente** los servicios y vehículos aprobados y confirma ambas evaluaciones. Cada servicio aplica a todos los vehículos marcados.
5. Pulsa **Generar código** y entrégalo en privado. Solo se muestra al emitirlo. Es válido por 48 horas para esa cuenta; emitir otro sustituye al anterior. El panel muestra la última invitación de las 20 cuentas más recientes. Puedes anular una invitación vigente desde la lista. Anular no desactiva a un proveedor ya afiliado.
6. En el teléfono, el aspirante entra en **Inicio → Afiliarme como proveedor**, pega el código y pulsa **Activar como proveedor**. Si tiene solicitudes activas debe terminarlas antes. El perfil cambia de cliente a proveedor y empieza desconectado. Los proveedores pendientes del piloto también pueden canjear el código; los aprobados conservan su acceso.

El panel gestiona invitaciones, no evalúa candidatos automáticamente ni almacena documentos. Solo como alternativa administrativa, se puede emitir desde SQL Editor con [`supabase/invitar_proveedor.sql`](supabase/invitar_proveedor.sql). No compartas el acceso a Supabase con los aspirantes.

En una base **de desarrollo** ya migrada, las [pruebas de invitaciones](supabase/tests/provider_invitations.sql) y [del panel](supabase/tests/invitation_panel.sql) comprueban permisos, emisión, canje y anulación en transacciones que se revierten al terminar.

### Panel portátil, sin servidor Next.js

El panel también funciona como un único HTML en Chrome. Incluye su interfaz y dependencias, pero necesita internet para conectarse directamente a Supabase. Usa la misma cuenta, autenticación y permisos que el panel web.

1. Para configurar la conexión automáticamente, desde la raíz, con la CLI de Supabase autenticada, ejecuta `supabase functions deploy panel-config --project-ref TU_PROYECTO --no-verify-jwt`. Solo esta función de configuración es pública: entrega la clave **publishable** predeterminada del proyecto antes del inicio de sesión. No consulta usuarios ni emite invitaciones. Sin esta función, usa **Configurar manualmente** y pega solo la clave `sb_publishable_…` cada vez que abras el archivo.
2. En `apps/admin`, ejecuta `npm ci` y `npm run portable -- TU_PROYECTO`. Sustituye `TU_PROYECTO` en ambos comandos por el identificador de 20 caracteres, no la URL ni una clave.
3. Abre `dist/index.html` directamente en Chrome o publica únicamente `dist` en un alojamiento estático con HTTPS. No modifiques ni minifiques el HTML al subirlo: el navegador verifica la integridad del script. Distribuye el archivo por un canal de confianza y reemplázalo al actualizar el panel.
