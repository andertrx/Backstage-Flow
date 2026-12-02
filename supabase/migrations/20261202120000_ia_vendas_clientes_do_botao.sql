-- 02/12/2026 — "Analisar conversas agora" também na página Vendas sugeridas (Account Manager sem o Tracking).
-- Lista só os clientes em que a pessoa pode pedir a análise E que têm WhatsApp com "Guardar as conversas" e "IA sugere vendas" ligados.
-- Não devolve nenhum dado de conversa; só id e nome do cliente.

create or replace function private.wa_ai_run_clients_impl()
returns table (client_id uuid, client_name text)
language sql stable security definer set search_path = '' as $$
  select distinct c.id, c.name
    from public.clients c
    join public.tracking_whatsapp_connections w on w.client_id = c.id
   where c.status = 'ativo'
     and w.excluded_at is null and w.enabled and w.store_messages and w.store_ack_at is not null and w.ai_suggest
     and private.wa_ai_can_run(c.id)
   order by c.name
$$;
revoke all on function private.wa_ai_run_clients_impl() from public, anon;
grant execute on function private.wa_ai_run_clients_impl() to authenticated;

create or replace function public.wa_ai_run_clients()
returns table (client_id uuid, client_name text)
language sql stable security invoker set search_path = '' as $$
  select * from private.wa_ai_run_clients_impl()
$$;
revoke all on function public.wa_ai_run_clients() from public, anon;
grant execute on function public.wa_ai_run_clients() to authenticated;
