-- Reverte a migração 20261206090000_r2_permissoes_monitoramento (Etapa 64, R2): devolve as permissões antigas
-- e recria a função de teste. Só use se algo do Monitoramento parar de funcionar por causa da limpeza.
grant select, truncate, trigger, references on table
  public.monitor_account_state, public.monitor_alert_events, public.monitor_alerts, public.monitor_deliveries,
  public.monitor_notifications, public.monitor_notify_prefs, public.monitor_rules, public.monitor_runs,
  public.monitor_settings, public.monitor_view_prefs
to anon, authenticated;

create or replace function private.monitor_probe_tmp() returns integer language plpgsql security definer set search_path = '' as $$
begin create temp table if not exists _mon_probe (id uuid) on commit drop; return 1; end; $$;
grant execute on function private.monitor_probe_tmp() to anon, authenticated;
