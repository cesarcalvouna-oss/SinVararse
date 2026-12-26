-- Solo lectura. Ejecutar en SQL Editor del proyecto de SinVararse.
with comprobaciones(nombre, correcto) as (
  values
    ('Tablas con seguridad RLS', (
      select count(*) = 5 from pg_class
      where relnamespace = to_regnamespace('public') and relkind = 'r' and relrowsecurity
        and relname in ('profiles', 'provider_profiles', 'service_requests', 'request_events', 'reviews')
    )),
    ('Registro y cambios de estado', (
      select count(*) = 5 from pg_trigger
      where tgenabled in ('O', 'A') and (tgrelid, tgname) in (
        (to_regclass('auth.users'), 'on_auth_user_created'),
        (to_regclass('public.provider_profiles'), 'guard_provider_profile_update'),
        (to_regclass('public.service_requests'), 'set_service_request_updated_at'),
        (to_regclass('public.service_requests'), 'record_provider_request_status'),
        (to_regclass('public.service_requests'), 'notify_provider_open_requests')
      )
    )),
    ('Afiliación por invitación',
      has_function_privilege('authenticated', to_regprocedure('public.redeem_provider_invitation(text)'), 'execute')
      and not has_function_privilege('anon', to_regprocedure('public.redeem_provider_invitation(text)'), 'execute')
      and not has_schema_privilege('authenticated', to_regnamespace('sinvararse_private'), 'usage')
      and not has_column_privilege('authenticated', to_regclass('public.provider_profiles'), 'verification_status', 'update')
      and to_regprocedure('sinvararse_private.invitar_proveedor(text,public.service_type[],public.vehicle_type[])') is not null
    ),
    ('Panel de invitaciones',
      has_function_privilege('authenticated', to_regprocedure('public.is_invitation_admin()'), 'execute')
      and has_function_privilege('authenticated', to_regprocedure('public.cancel_open_request(uuid)'), 'execute')
      and has_function_privilege('authenticated', to_regprocedure('public.admin_provider_candidate(text)'), 'execute')
      and has_function_privilege('authenticated', to_regprocedure('public.admin_issue_invitation(uuid,text,public.service_type[],public.vehicle_type[],boolean,boolean)'), 'execute')
      and has_function_privilege('authenticated', to_regprocedure('public.admin_recent_invitations()'), 'execute')
      and has_function_privilege('authenticated', to_regprocedure('public.admin_revoke_invitation(uuid,timestamptz)'), 'execute')
    ),
    ('Contacto de cliente y proveedor',
      has_function_privilege('authenticated', to_regprocedure('public.request_client_contact(uuid)'), 'execute')
      and has_function_privilege('authenticated', to_regprocedure('public.request_provider_contact(uuid)'), 'execute')
    ),
    ('Políticas de acceso', (
      select count(*) = 12 from pg_policies
      where (schemaname, tablename, policyname) in (
        ('public', 'profiles', 'profiles_read_self_or_admin'),
        ('public', 'profiles', 'profiles_update_self'),
        ('public', 'provider_profiles', 'provider_profiles_read'),
        ('public', 'provider_profiles', 'provider_profiles_update_self_or_admin'),
        ('public', 'service_requests', 'service_requests_read'),
        ('public', 'service_requests', 'service_requests_create_own'),
        ('public', 'service_requests', 'service_requests_update_as_provider'),
        ('public', 'request_events', 'request_events_read_participant_or_admin'),
        ('public', 'reviews', 'reviews_create_for_completed_request'),
        ('public', 'reviews', 'reviews_read_own_receipt'),
        ('storage', 'objects', 'request_photos_upload_own'),
        ('realtime', 'messages', 'provider_open_requests_broadcast')
      )
    )),
    ('Seguimiento en tiempo real', exists (
      select 1 from pg_publication_tables join pg_publication using (pubname)
      where pubname = 'supabase_realtime' and pubupdate
        and schemaname = 'public' and tablename = 'service_requests'
    )),
    ('Fotos privadas', exists (
      select 1 from storage.buckets where id = 'request-photos' and not public and file_size_limit = 5242880
        and allowed_mime_types @> array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif']
    ))
)
select nombre, case when correcto then 'OK' else 'REVISAR' end as resultado
from comprobaciones;
