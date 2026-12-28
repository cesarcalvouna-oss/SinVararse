begin;

-- Payment history is a recent activity feed, not a source of outstanding jobs.
create or replace function public.reportable_jobs()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', j.id, 'service_type', j.service_type, 'pickup_reference', j.pickup_reference
  ) order by j.updated_at desc, j.id), '[]'::jsonb)
  from public.service_requests j
  where j.client_id = (select auth.uid()) and j.status = 'completed'
    and j.provider_id is not null and j.provider_id <> j.client_id
    and not exists (
      select from sinvararse_private.payments p where p.request_id = j.id and p.state <> 'rejected'
    );
$$;
revoke all on function public.reportable_jobs() from public, anon, authenticated;
grant execute on function public.reportable_jobs() to authenticated;

commit;
