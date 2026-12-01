-- 30/11/2026 (pedido do Ander): empresa desabilitada (cliente "encerrado") sai de tudo.
-- A "Situação da coleta" (Monitoramento, Sincronização e o aviso de dados atrasados) não lista
-- mais as contas de cliente encerrado ou excluído. Nada é apagado: reativando o cliente, volta.
create or replace function public.sync_overview()
 returns table(ad_account_id uuid, client_id uuid, client_name text, platform_id text, external_id text, name text, is_test_account boolean, has_connection boolean, status text, last_attempt_at timestamp with time zone, last_success_at timestamp with time zone, next_run_at timestamp with time zone, last_error_message text, running boolean, run_status text, run_started_at timestamp with time zone, run_finished_at timestamp with time zone, run_duration_ms integer, run_records integer, run_trigger text, run_error text)
 language sql
 stable
 set search_path to ''
as $function$
  select a.id, a.client_id, c.name, a.platform_id, a.external_id, a.name,
         coalesce(a.is_test_account, false), a.connection_id is not null,
         coalesce(s.status, 'pendente'), s.last_attempt_at, s.last_success_at, s.next_run_at,
         s.last_error_message, coalesce(s.locked_until > now(), false),
         r.status, r.started_at, r.finished_at, r.duration_ms, r.records_updated, r.trigger, r.error_message
  from public.ad_accounts a
  join public.clients c on c.id = a.client_id
  left join public.sync_state s on s.ad_account_id = a.id
  left join lateral (
    select * from public.sync_runs x
    where x.ad_account_id = a.id and x.trigger <> 'historico'
    order by x.started_at desc limit 1
  ) r on true
  where a.unlinked_at is null
    and c.status <> 'encerrado'
    and c.excluded_at is null
  order by c.name, a.platform_id, a.name
$function$;
