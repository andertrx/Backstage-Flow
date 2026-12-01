-- Item 9: Remove o cron job wa-messages-purge que apagava mensagens WhatsApp
-- com mais de 7 dias. A limpeza por retention_days é feita pelo sistema geral
-- de limpeza de eventos, que respeita a configuração de cada container.

select cron.unschedule('wa-messages-purge');
