# SinVararse

## Preparar Supabase

Las migraciones se ejecutan al configurar el proyecto, **no cada vez que inicias la app**.
Si ya las ejecutaste o viste `already exists` (42710 o 42723), abre una consulta nueva y ejecuta
[`supabase/verificar.sql`](supabase/verificar.sql). Solo comprueba la configuración, sin modificar datos.
Las ocho comprobaciones cubren el esquema inicial hasta el panel exclusivo. Aplica también las
migraciones 08–16 del paso 1 antes de usar esta versión. Si aparece **REVISAR**, usa las versiones actuales
del paso 1 en orden y vuelve a comprobar. Puedes repetirlas sobre la instalación de SinVararse:
conservan las filas y vuelven a aplicar las funciones, permisos y políticas de la app.
Si personalizaste esos permisos o políticas, compara los cambios antes de ejecutar.
Si **Seguimiento en tiempo real** sigue en **REVISAR**, comprueba que la publicación
`supabase_realtime` incluya los cambios `UPDATE`. Los scripts no cambian esa opción global.

1. Abre tu proyecto de desarrollo en Supabase. En **SQL Editor → New query**, ejecuta en orden [la migración inicial](supabase/migrations/20260101000000_init_schema.sql), [cliente](supabase/migrations/20260102000000_client_flow.sql), [proveedor](supabase/migrations/20260103000000_provider_flow.sql), [invitaciones](supabase/migrations/20260104000000_provider_invitations.sql), [solicitudes y afiliación](supabase/migrations/20260106000000_request_affiliation.sql) y [panel exclusivo](supabase/migrations/20260107000000_exclusive_invitation_panel.sql). Ejecuta cada archivo en una consulta separada y omite las migraciones ya aplicadas. La 07 sustituye al panel piloto de la 05: incluso si instalaste la 05, aplica la 07 y designa al titular del panel siguiendo las instrucciones de abajo.
   Después aplica [límites de solicitudes](supabase/migrations/20260108000000_request_limits.sql), [tarifas y pagos](supabase/migrations/20260109000000_pricing.sql), [asistencia vial](supabase/migrations/20260110000000_roadside_assistance.sql), [servicios pendientes de pago](supabase/migrations/20260111000000_reportable_jobs.sql) y [pagos anteriores a la afiliación](supabase/migrations/20260112000000_prior_client_payments.sql). Antes de la 08 resuelve cualquier caso de más de un auxilio activo por cuenta. No se cancelan solicitudes automáticamente.
   Termina con [perfil y actividad](supabase/migrations/20260113000000_account.sql), [identidad](supabase/migrations/20260114000000_identity.sql) y [permisos](supabase/migrations/20260115000000_identity_access.sql). Activa las dos últimas juntas con el panel y la app 0.3.0: incluso las cuentas existentes requieren verificación para nuevos auxilios. Los servicios aceptados pueden continuar; los abiertos no se asignan hasta verificar al cliente.
   Para 0.5.0 aplica también [buzón de reclamos](supabase/migrations/20260116000000_complaints.sql) y actualiza el panel y los clientes.
2. Si quieres datos de ejemplo, abre otra consulta, pega [`supabase/seed.sql`](supabase/seed.sql) y pulsa **Run**. Puedes ejecutarla de nuevo sin duplicar los datos. No uses este paso en producción.
3. En **Table Editor → public** verás las cinco tablas. Los datos de prueba no incluyen cuentas con contraseña: regístrate desde la app para probar el acceso.
4. Copia la **Project URL** y la clave pública **publishable** desde **Connect** o los ajustes del proyecto. No uses `service_role` ni una clave secreta. Activa la confirmación de correo en Auth.

## Web y verificación de identidad

Publica en dos sitios HTTPS separados, sin compartir almacenamiento ni credenciales administrativas. Usa las variables públicas del paso 4 para compilar. En `apps/mobile` ejecuta `npm ci` y `npx expo export -p web`; en `apps/admin`, `npm ci` y `npm run portable -- IDENTIFICADOR_DEL_PROYECTO`. Publica cada `dist` por separado. En Netlify conserva `_headers` y la regla SPA `_redirects`. Ajusta el Site URL de Supabase Auth al sitio de clientes. Antes de ampliar el tráfico, revisa la [política de teselas de OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) o contrata un proveedor de mapas.

**Identidad** en el panel muestra hasta 100 solicitudes, en orden de llegada. Solo el operador puede abrir una a la vez. Compara el nombre y ambas imágenes; si no puedes confirmar, solicita otro envío. Es una revisión visual, no valida el documento contra registros oficiales ni detecta suplantación automáticamente. La cuenta operadora no se verifica a sí misma ni pide auxilio. Para prestar servicios también se necesita la invitación presencial.

El avatar privado es independiente de la selfie. La revisión guarda JPEG reducidos en una tabla privada sin acceso directo desde la aplicación. Las imágenes se eliminan de la fila al decidir o retirar el envío. Caducan a los siete días: en Supabase comprueba la ejecución de `sinvararse-expire-identity` en Cron cada 15 minutos. En PostgreSQL sin pg_cron programa la misma limpieza externamente antes de aceptar documentos. Los respaldos pueden conservar copias. Define una política de privacidad, responsable de atención y plazos de respaldo antes de distribuir la aplicación. No registres cuerpos de solicitudes ni respuestas de identidad. Prueba con datos sintéticos en desarrollo (`supabase/tests/identity.sql`).

## Reclamos y avisos de auxilio

En **Actividad → Reclamo** una cuenta con correo confirmado puede enviar un mensaje general o elegir uno de sus últimos 20 servicios como cliente o proveedor. No se requiere identidad aprobada para reclamar. Máximo cinco mensajes por hora y cuenta, de 10 a 1200 caracteres. El operador consulta los mensajes y referencias en **Buzón → Nuevos / Leídos**. El contador se actualiza cada 30 segundos con el panel visible. Leer un reclamo no lo elimina ni responde al remitente. El texto se conserva hasta eliminar la cuenta; no envíes documentos ni credenciales.

El APK incluye un módulo local de Expo para mostrar un aviso silencioso al pasar a segundo plano con una solicitud de cliente abierta, aceptada, en camino o en sitio. Android 13+ pide permiso. Al tocarlo se abre Seguimiento, que comprueba la sesión y la cuenta propietaria. Si no hay permiso, usa **Inicio → Volver al seguimiento**. Para probar el módulo necesitas compilar el APK, no Expo Go.

En la web independiente con HTTPS y navegador compatible, pulsa **Avisarme al salir de la pestaña** en Seguimiento. Conserva la pestaña abierta. Publica `reminder.js` en la raíz; solo maneja avisos locales, no intercepta peticiones ni guarda respuestas. No hay notificaciones push: si el sistema suspende la app o se pierde la conexión, un aviso puede reflejar el último estado conocido hasta volver a conectarse.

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
5. Todas las altas públicas empiezan como **Cliente** sin código. La barra inferior reúne **Inicio**, **Actividad**, **Pagos** y **Perfil**. En **Perfil → Verificación** envía cédula y selfie. En **Inicio** pulsa **Iniciar** para consultar el mapa. Pulsa **Perfil → Cerrar sesión** y vuelve a entrar.

6. Con una cuenta **Cliente** verificada, acepta el permiso de ubicación o marca tu posición en el mapa. Toca **Pedir Auxilio**, completa los datos y envía la solicitud. La foto es opcional (máximo 5 MB). Si falla la subida, puedes enviarla sin foto.
7. La pantalla **Seguimiento** muestra los cambios en vivo. Al asignarse un proveedor aprobado, verás sus datos de contacto si los registró. Cuando el servicio esté completado, podrás calificarlo una vez.

8. Para probar como **Proveedor**, registra y confirma otra cuenta. Sigue el proceso de afiliación de abajo. Usa un servicio y un vehículo compatibles con la solicitud de tu cliente.
9. En el panel del proveedor, desliza para actualizar y activa **En línea**. Acepta la solicitud y avanza por **En camino → En sitio → Completado**. La cuenta cliente puede ver el progreso desde **Seguimiento**.

Si Expo Go muestra `Failed to download remote update`, comprueba que Metro sigue activo y escanea su QR actual. Para evitar cortes del túnel usa `npm start` en la misma red local. Para probar sin herramientas de desarrollo y con una descarga más ligera, usa `npm run pilot`. Expo Go no es una instalación independiente.

## Panel de administrador

1. Usa una cuenta de SinVararse con correo confirmado. En SQL Editor ejecuta [`supabase/crear_admin.sql`](supabase/crear_admin.sql) reemplazando el correo de ejemplo por el de esa cuenta. Solo esa cuenta puede operar el panel. El permiso exige que coincidan el identificador de usuario y el correo confirmado. No cambia el rol móvil ni da acceso global. Repetir el paso para otra cuenta sustituye al titular anterior.
2. Para ejecutar el panel localmente usa Node.js 24, entra en `apps/admin` y ejecuta `npm ci`. Configura `EXPO_PUBLIC_SUPABASE_URL` (HTTPS) y `EXPO_PUBLIC_SUPABASE_ANON_KEY` (clave `sb_publishable_…`) del mismo proyecto en el entorno o en `.env.local`. Ejecuta `npm run build` y `npm start`. Abre `http://localhost:3000`. En un servidor remoto usa HTTPS.
3. Entra con la cuenta administrativa. La sesión del panel se guarda solo en memoria. Al recargar deberás iniciar sesión de nuevo.
4. Verifica en persona la identidad y el correo confirmado del aspirante. Tras la entrevista y la prueba práctica, busca la cuenta, elige **únicamente** los servicios y vehículos aprobados y confirma ambas evaluaciones. Cada servicio aplica a todos los vehículos marcados.
5. Pulsa **Generar código** y entrégalo en privado. Solo se muestra al emitirlo. Es válido por 48 horas para esa cuenta; emitir otro sustituye al anterior. El panel muestra la última invitación de las 20 cuentas más recientes. Puedes anular una invitación vigente desde la lista. Anular no desactiva a un proveedor ya afiliado.
6. En el teléfono, el aspirante entra en **Perfil → Afiliarme como proveedor**, pega el código y pulsa **Activar como proveedor**. Si tiene solicitudes activas debe terminarlas antes. El perfil cambia de cliente a proveedor y empieza desconectado. Los proveedores pendientes del piloto también pueden canjear el código; los aprobados conservan su acceso.

**Grúa o remolque** es un solo servicio para vehículos, no pasajeros. Verifica el equipo para cada categoría autorizada antes de marcar grúa especializada. La base exige esa aprobación para camiones, camionetas y ruedas bloqueadas o de estado desconocido. Los códigos anteriores no la conceden. Un mecánico en sitio puede finalizar su visita recomendando una grúa: el cliente decide si envía una nueva solicitud.

En **Tasas y precios** publica los valores de 1 USD en VES y COP. El día cambia a medianoche en Venezuela; si la tasa vence solo se admite reportar en USD. Los precios y el porcentaje son opcionales y se conservan al actualizar las tasas. El precio y la comisión se fijan al reportar el pago, no al pedir auxilio.

En **Pagos** el cliente reporta un pago externo con su referencia. El panel confirma los depósitos anuales tras comprobar el ingreso y liquida las comisiones mensuales. Los proveedores revisan sus pagos directos en la app. No hay transferencias, validación bancaria ni descuentos automáticos por suscripción.

El panel gestiona invitaciones, no evalúa candidatos automáticamente ni almacena documentos. Solo como alternativa administrativa, se puede emitir desde SQL Editor con [`supabase/invitar_proveedor.sql`](supabase/invitar_proveedor.sql). No compartas el acceso a Supabase con los aspirantes.

En una base **de desarrollo** ya migrada, las [pruebas de invitaciones](supabase/tests/provider_invitations.sql) y [del panel](supabase/tests/invitation_panel.sql) comprueban permisos, emisión, canje y anulación en transacciones que se revierten al terminar.

### Panel portátil, sin servidor Next.js

El panel también funciona como un único HTML en Chrome. Incluye su interfaz y dependencias, pero necesita internet para conectarse directamente a Supabase. Usa la misma cuenta, autenticación y permisos que el panel web.

1. Para abrir directamente el inicio de sesión, exporta en el entorno `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` del proyecto. El HTML incluye esa configuración pública y no oculta su contenido: usa únicamente una clave **publishable**, nunca una clave de servidor. Si no la incluyes, el panel intenta consultar la función `panel-config` y, si no está disponible, pide la clave pública manualmente.
2. En `apps/admin`, ejecuta `npm ci` y `npm run portable -- TU_PROYECTO`. Sustituye `TU_PROYECTO` por el identificador de 20 caracteres, no la URL ni una clave.
3. Abre `dist/index.html` directamente en Chrome o publica únicamente `dist` en un alojamiento estático con HTTPS. No modifiques ni minifiques el HTML al subirlo: el navegador verifica la integridad del script. Distribuye el archivo por un canal de confianza y reemplázalo al actualizar el panel.
