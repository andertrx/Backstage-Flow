-- 01/12/2026: tira a tarefa diária "wa-messages-purge" (vinda da revisão da branch feat/audit-fixes).
-- Desde a T5.7 (08/11/2026) as conversas do WhatsApp são guardadas SEM prazo (só o admin apaga):
-- nenhuma mensagem tem expires_at preenchido e a limpeza nunca apagou nada (sem registro em audit_logs).
-- A função private.wa_messages_purge() fica, sem uso, para não mexer em mais nada.
select cron.unschedule('wa-messages-purge')
 where exists (select 1 from cron.job where jobname = 'wa-messages-purge');
