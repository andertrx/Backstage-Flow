-- Etapa 64, R2 (06/12/2026) — limpeza de permissões antigas (achado A15 da auditoria 64.0.5).
-- As 10 tabelas do Monitoramento tinham permissões padrão que sobraram (SELECT, TRUNCATE, TRIGGER, REFERENCES)
-- para não logados (anon) e logados (authenticated). O site e as funções usam só funções do banco (RPC), nunca a tabela direto.
--   * anon: perde tudo (nunca precisou de nada aqui).
--   * authenticated: perde TRUNCATE, TRIGGER e REFERENCES; a leitura (SELECT) fica, porque continua barrada pelo RLS.
-- Também remove a função de teste esquecida private.monitor_probe_tmp (só criava uma tabela temporária vazia).
-- Nada de dado é apagado. Reversão: supabase/rollback/voltar_r2_permissoes_monitoramento_2026_12_06.sql

revoke all on table
  public.monitor_account_state, public.monitor_alert_events, public.monitor_alerts, public.monitor_deliveries,
  public.monitor_notifications, public.monitor_notify_prefs, public.monitor_rules, public.monitor_runs,
  public.monitor_settings, public.monitor_view_prefs
from anon;

revoke truncate, trigger, references on table
  public.monitor_account_state, public.monitor_alert_events, public.monitor_alerts, public.monitor_deliveries,
  public.monitor_notifications, public.monitor_notify_prefs, public.monitor_rules, public.monitor_runs,
  public.monitor_settings, public.monitor_view_prefs
from authenticated;

drop function if exists private.monitor_probe_tmp();
