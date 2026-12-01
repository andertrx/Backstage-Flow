-- Modifica tracking_capi_finish para inserir eventos descartados na dead letter table.
-- A função original era SQL; convertida para PL/pgSQL para adicionar o INSERT.

create or replace function public.tracking_capi_finish(p_results jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tracking_capi_queue q
     set status = case when (r ->> 'ok')::boolean then 'enviado' when q.attempts >= 6 then 'descartado' else 'erro' end,
         sent_at = case when (r ->> 'ok')::boolean then now() else q.sent_at end,
         last_error = case when (r ->> 'ok')::boolean then null else left(r ->> 'error', 500) end,
         next_attempt_at = now() + case q.attempts when 1 then interval '1 minute' when 2 then interval '5 minutes'
                                   when 3 then interval '30 minutes' when 4 then interval '2 hours' else interval '6 hours' end,
         locked_until = null,
         ip_address = case when (r ->> 'ok')::boolean or q.attempts >= 6 then null else q.ip_address end,
         user_agent = case when (r ->> 'ok')::boolean or q.attempts >= 6 then null else q.user_agent end
    from jsonb_array_elements(p_results) r
   where q.id = (r ->> 'id')::bigint and q.status = 'enviando';

  insert into public.tracking_capi_dead_letters (container_id, client_id, event_id, destination_id, kind, payload, last_error, attempts)
    select q.container_id, q.client_id, q.event_id, q.destination_id, 'capi',
           jsonb_build_object(
             'event_id', q.event_id, 'event_name', q.event_name,
             'occurred_at', to_jsonb(q.occurred_at), 'visitor_id', q.visitor_id,
             'lead_id', q.lead_id, 'page_url', q.page_url,
             'custom_data', q.custom_data, 'attempts', q.attempts
           ),
           q.last_error, q.attempts
      from public.tracking_capi_queue q
     where q.status = 'descartado'
       and not exists (
         select 1 from public.tracking_capi_dead_letters dl
          where dl.event_id = q.event_id and dl.destination_id = q.destination_id
       );
end;
$$;

revoke all on function public.tracking_capi_finish(jsonb) from public, anon, authenticated;
grant execute on function public.tracking_capi_finish(jsonb) to service_role;
