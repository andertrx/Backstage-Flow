-- 02/12/2026 (pedido do Ander): botão "Analisar conversas agora" por cliente (a rodada das 3h continua igual).
-- Quem pode: administrador, gestor e o Account Manager do cliente. No máximo 1 análise por cliente a cada 10 minutos.
-- O banco confere a permissão e chama a função wa-ai (com a senha interna, como a rodada das 3h) só para aquele cliente.

-- Conversas do dia: agora dá para pedir só um cliente (p_client). Sem cliente = todos (rodada das 3h).
drop function if exists public.wa_ai_batch(integer);
create function public.wa_ai_batch(p_hours integer default 24, p_client uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $function$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select m.client_id, m.connection_id, m.wa_hash, max(m.push_name) as push_name, max(m.phone_tail) as phone_tail,
           jsonb_agg(jsonb_build_object('d', m.direction, 'at', m.at, 'b', m.body) order by m.at) as messages
      from public.tracking_wa_messages m
      join public.tracking_whatsapp_connections c on c.id = m.connection_id and c.enabled and c.store_messages and c.ai_suggest
     where m.at > now() - make_interval(hours => least(greatest(p_hours, 1), 72))
       and (p_client is null or m.client_id = p_client)
       and private.client_is_active(m.client_id)
       and not exists (
         select 1 from public.tracking_contacts k
           join public.tracking_contact_history h on h.contact_id = k.id and h.kind = 'venda' and h.at > now() - interval '2 days'
          where k.client_id = m.client_id and k.ph_hash = m.wa_hash)
     group by m.client_id, m.connection_id, m.wa_hash
     order by max(m.at) desc limit 200
  ) x
$function$;
revoke all on function public.wa_ai_batch(integer, uuid) from public, anon, authenticated;
grant execute on function public.wa_ai_batch(integer, uuid) to service_role;

-- Cada análise manual (para a tela mostrar o resultado). Poucas linhas: guardado sem prazo.
create table public.wa_ai_manual_runs (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references public.clients (id),
  requested_by  uuid references auth.users (id) on delete set null,
  requested_at  timestamptz not null default now(),
  status        text not null default 'rodando' check (status in ('rodando', 'concluida', 'falhou')),
  analisadas    integer,
  sugestoes     integer,
  erro          text check (char_length(erro) <= 300),
  finished_at   timestamptz
);
comment on table public.wa_ai_manual_runs is 'Análises manuais da IA de vendas ("Analisar conversas agora"): quem pediu, quando e o resultado (quantas conversas e sugestões). Sem texto de conversa. Guardado sem prazo (poucas linhas).';
create index wa_ai_manual_runs_client_idx on public.wa_ai_manual_runs (client_id, requested_at desc);
alter table public.wa_ai_manual_runs enable row level security;
revoke all on table public.wa_ai_manual_runs from anon, authenticated;
grant select on table public.wa_ai_manual_runs to authenticated;

-- Administrador, gestor ou o AM do cliente.
create or replace function private.wa_ai_can_run(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.current_user_role()::text, '') in ('admin', 'gestor')
      or exists (select 1 from public.ops_client_ops o where o.client_id = p_client and o.am_user_id = (select auth.uid()))
$$;
revoke all on function private.wa_ai_can_run(uuid) from public, anon;
grant execute on function private.wa_ai_can_run(uuid) to authenticated;

create policy wa_ai_manual_runs_select on public.wa_ai_manual_runs for select to authenticated
  using ((select private.wa_ai_can_run(client_id)));

create or replace function private.wa_ai_run_now_impl(p_client uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_url text := (select value from private.app_settings where key = 'functions_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'sync_cron_secret');
  v_last timestamptz;
  v_id uuid;
begin
  if p_client is null or not private.wa_ai_can_run(p_client) then
    raise exception 'Só administrador, gestor ou o Account Manager do cliente podem pedir a análise.' using errcode = '42501';
  end if;
  if not coalesce((select s.enabled and s.has_key from public.wa_ai_settings s where s.id), false) then
    raise exception 'A IA de vendas está desligada ou sem chave (Tracking → Configurações → IA de vendas sugeridas).' using errcode = '22023';
  end if;
  if not exists (select 1 from public.tracking_whatsapp_connections w where w.client_id = p_client and w.excluded_at is null
                  and w.enabled and w.store_messages and w.store_ack_at is not null and w.ai_suggest) then
    raise exception 'Este cliente não tem WhatsApp com "Guardar as conversas" e "IA sugere vendas" ligados.' using errcode = '22023';
  end if;
  select max(requested_at) into v_last from public.wa_ai_manual_runs where client_id = p_client;
  if v_last > now() - interval '10 minutes' then
    raise exception 'A IA já analisou este cliente há pouco. Tente de novo em % min.', greatest(1, ceil(extract(epoch from (v_last + interval '10 minutes' - now())) / 60)::int) using errcode = '22023';
  end if;
  if v_url is null or v_secret is null then
    raise exception 'O servidor da IA não está configurado.' using errcode = '22023';
  end if;
  -- Trava até a função wa-ai nova (que entende "só este cliente") estar publicada: a antiga analisaria todos os clientes.
  if coalesce((select value from private.app_settings where key = 'wa_ai_manual_ativo'), '') <> 'sim' then
    raise exception 'A análise na hora ainda está sendo ligada. Tente mais tarde.' using errcode = '22023';
  end if;
  insert into public.wa_ai_manual_runs (client_id, requested_by) values (p_client, (select auth.uid())) returning id into v_id;
  perform net.http_post(
    url := v_url || '/wa-ai',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := jsonb_build_object('action', 'run', 'clientId', p_client, 'runId', v_id),
    timeout_milliseconds := 120000);
  insert into public.audit_logs (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), 'wa_ai.manual', 'client', p_client::text, jsonb_build_object('run', v_id));
  return v_id;
end $$;
revoke all on function private.wa_ai_run_now_impl(uuid) from public, anon, authenticated;

create or replace function public.wa_ai_run_now(p_client uuid)
returns uuid language sql security definer set search_path = '' as $$ select private.wa_ai_run_now_impl(p_client) $$;
revoke all on function public.wa_ai_run_now(uuid) from public, anon;
grant execute on function public.wa_ai_run_now(uuid) to authenticated;

-- A função wa-ai avisa o resultado (só com a senha interna, pelo service_role).
create or replace function public.wa_ai_manual_done(p_run uuid, p jsonb)
returns void language sql security definer set search_path = '' as $$
  update public.wa_ai_manual_runs
     set status = case when coalesce(p ->> 'erro', '') = '' then 'concluida' else 'falhou' end,
         analisadas = nullif(p ->> 'analisadas', '')::int, sugestoes = nullif(p ->> 'sugestoes', '')::int,
         erro = left(nullif(p ->> 'erro', ''), 300), finished_at = now()
   where id = p_run and status = 'rodando'
$$;
revoke all on function public.wa_ai_manual_done(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.wa_ai_manual_done(uuid, jsonb) to service_role;
