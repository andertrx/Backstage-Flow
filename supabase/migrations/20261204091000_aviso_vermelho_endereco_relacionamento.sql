-- Etapa 57: o aviso de "cliente sem contato" leva para /relacionamento, que precisa ser um endereço aceito nas notificações
-- (a regra existe para só aceitar endereços internos do CRM).
alter table public.ops_notifications drop constraint ops_notifications_link_check;
alter table public.ops_notifications add constraint ops_notifications_link_check check (link ~ '^/(operacoes|tracking|relacionamento)');
