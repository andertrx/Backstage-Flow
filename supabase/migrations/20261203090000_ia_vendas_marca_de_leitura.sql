-- 03/12/2026 — IA de vendas: "marca de leitura" por conversa (pedido do Ander).
--  * A IA só lê de novo uma conversa quando chega mensagem nova (nada de reler o que já leu, nada esquecido).
--  * Rodada automática (3h): conversas com mensagem nos últimos 3 dias que ainda não foram lidas; em rodadas até acabar,
--    com teto de 500 conversas por noite (o que passar fica para a noite seguinte, com aviso).
--  * Botão manual: período "De / Até" (até 31 dias para trás), por padrão só as não lidas; opção "reavaliar".
-- Nada de texto de conversa nas tabelas novas nem em log.

-- 1) Marca de leitura: até qual mensagem a IA já leu em cada conversa.
create table public.wa_ai_conversas_lidas (
  connection_id uuid not null references public.tracking_whatsapp_connections (id) on delete cascade,
  wa_hash       text not null check (wa_hash ~ '^[0-9a-f]{64}$'),
  client_id     uuid not null references public.clients (id),
  last_msg_at   timestamptz not null,
  analyzed_at   timestamptz not null default now(),
  primary key (connection_id, wa_hash)
);
comment on table public.wa_ai_conversas_lidas is 'IA de vendas: até qual mensagem a IA já leu em cada conversa (sem texto, sem telefone; wa_hash é o código da conversa). Uma linha por conversa, guardada sem prazo.';
create index wa_ai_conversas_lidas_client_idx on public.wa_ai_conversas_lidas (client_id);
alter table public.wa_ai_conversas_lidas enable row level security;
revoke all on table public.wa_ai_conversas_lidas from anon, authenticated;
grant select on table public.wa_ai_conversas_lidas to authenticated;
create policy wa_ai_conversas_lidas_select on public.wa_ai_conversas_lidas for select to authenticated
  using ((select private.wa_ai_can_run(client_id)));

-- 2) Período e progresso de cada análise manual.
alter table public.wa_ai_manual_runs
  add column periodo_de date,
  add column periodo_ate date,
  add column reavaliar boolean not null default false,
  add column pendentes integer;

-- 3) Conversas que precisam ser lidas num período (base do lote e da contagem).
--    Não lidas = sem marca, ou com mensagem mais nova que a marca. Reavaliar = todas, menos as já lidas nesta mesma análise.
create or replace function private.wa_ai_pending(p_client uuid, p_from timestamptz, p_to timestamptz, p_reavaliar boolean, p_desde timestamptz)
returns table (client_id uuid, connection_id uuid, wa_hash text, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with conv as (
    select m.client_id, m.connection_id, m.wa_hash, max(m.at) as last_at
      from public.tracking_wa_messages m
      join public.tracking_whatsapp_connections c on c.id = m.connection_id
       and c.enabled and c.store_messages and c.ai_suggest and c.excluded_at is null
     where m.at >= p_from and m.at <= p_to
       and (p_client is null or m.client_id = p_client)
       and private.client_is_active(m.client_id)
     group by m.client_id, m.connection_id, m.wa_hash
  )
  select conv.client_id, conv.connection_id, conv.wa_hash, conv.last_at
    from conv
    left join public.wa_ai_conversas_lidas l on l.connection_id = conv.connection_id and l.wa_hash = conv.wa_hash
   where case when coalesce(p_reavaliar, false)
              then l.analyzed_at is null or l.analyzed_at < coalesce(p_desde, now())
              else l.last_msg_at is null or conv.last_at > l.last_msg_at end
     -- venda já registrada nos últimos 2 dias: não precisa da IA (igual ao lote antigo)
     and not exists (
       select 1 from public.tracking_contacts k
         join public.tracking_contact_history h on h.contact_id = k.id and h.kind = 'venda' and h.at > now() - interval '2 days'
        where k.client_id = conv.client_id and k.ph_hash = conv.wa_hash)
$$;
revoke all on function private.wa_ai_pending(uuid, timestamptz, timestamptz, boolean, timestamptz) from public, anon, authenticated;

-- 4) Lote para a função wa-ai (só o servidor): as mais antigas primeiro, com as últimas 40 mensagens de cada uma.
create or replace function public.wa_ai_batch_v2(p jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  with args as (
    select nullif(p ->> 'client', '')::uuid as client, (p ->> 'from')::timestamptz as f, (p ->> 'to')::timestamptz as t,
           coalesce((p ->> 'reavaliar')::boolean, false) as reav, coalesce((p ->> 'desde')::timestamptz, now()) as desde,
           least(greatest(coalesce((p ->> 'limit')::int, 20), 1), 50) as lim
  ), pend as (
    select x.* from args a, private.wa_ai_pending(a.client, a.f, a.t, a.reav, a.desde) x
  ), lote as (
    select * from pend order by last_at asc limit (select lim from args)
  )
  select jsonb_build_object(
    'pendentes', (select count(*) from pend),
    'lote', coalesce((
      select jsonb_agg(jsonb_build_object(
               'client_id', l.client_id, 'connection_id', l.connection_id, 'wa_hash', l.wa_hash, 'last_at', l.last_at,
               'push_name', mm.push_name, 'phone_tail', mm.phone_tail, 'messages', mm.messages) order by l.last_at)
        from lote l
        cross join lateral (
          select max(z.push_name) as push_name, max(z.phone_tail) as phone_tail,
                 jsonb_agg(jsonb_build_object('d', z.direction, 'at', z.at, 'b', z.body) order by z.at) as messages
            from (select m.direction, m.at, m.body, m.push_name, m.phone_tail
                    from public.tracking_wa_messages m
                   where m.connection_id = l.connection_id and m.wa_hash = l.wa_hash and m.at <= (select t from args)
                   order by m.at desc limit 40) z
        ) mm), '[]'::jsonb))
$$;
revoke all on function public.wa_ai_batch_v2(jsonb) from public, anon, authenticated;
grant execute on function public.wa_ai_batch_v2(jsonb) to service_role;

-- 5) Grava a marca depois que a IA leu a conversa (só o servidor).
create or replace function public.wa_ai_mark(p jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.wa_ai_conversas_lidas (connection_id, wa_hash, client_id, last_msg_at, analyzed_at)
  select c.id, p ->> 'wa_hash', c.client_id, (p ->> 'last_at')::timestamptz, now()
    from public.tracking_whatsapp_connections c
   where c.id = (p ->> 'connection_id')::uuid and (p ->> 'wa_hash') ~ '^[0-9a-f]{64}$' and (p ->> 'last_at') is not null
  on conflict (connection_id, wa_hash) do update
    set last_msg_at = greatest(public.wa_ai_conversas_lidas.last_msg_at, excluded.last_msg_at), analyzed_at = now()
$$;
revoke all on function public.wa_ai_mark(jsonb) from public, anon, authenticated;
grant execute on function public.wa_ai_mark(jsonb) to service_role;

-- 6) Próxima rodada (a função wa-ai tem tempo limitado; continua chamando a si mesma pelo banco). Só o servidor.
create or replace function public.wa_ai_continue(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url text := (select value from private.app_settings where key = 'functions_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'sync_cron_secret');
begin
  if v_url is null or v_secret is null or jsonb_typeof(p) <> 'object' then return; end if;
  perform net.http_post(
    url := v_url || '/wa-ai',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := p || jsonb_build_object('action', 'run'),
    timeout_milliseconds := 120000);
end $$;
revoke all on function public.wa_ai_continue(jsonb) from public, anon, authenticated;
grant execute on function public.wa_ai_continue(jsonb) to service_role;

-- 7) Progresso da análise manual (a tela mostra "X de Y").
create or replace function public.wa_ai_manual_progress(p_run uuid, p jsonb)
returns void language sql security definer set search_path = '' as $$
  update public.wa_ai_manual_runs
     set analisadas = nullif(p ->> 'analisadas', '')::int, sugestoes = nullif(p ->> 'sugestoes', '')::int
   where id = p_run and status = 'rodando'
$$;
revoke all on function public.wa_ai_manual_progress(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.wa_ai_manual_progress(uuid, jsonb) to service_role;

-- 8) Período do botão manual, no fuso de Brasília: até 31 dias para trás, "Até" no máximo hoje.
create or replace function private.wa_ai_window(p_from date, p_to date, out f timestamptz, out t timestamptz)
language plpgsql stable set search_path = '' as $$
declare
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_from date := coalesce(p_from, v_today - 2);
  v_to date := coalesce(p_to, v_today);
begin
  if v_to > v_today then raise exception 'A data "Até" não pode ser depois de hoje.' using errcode = '22023'; end if;
  if v_from > v_to then raise exception 'A data "De" precisa ser antes da data "Até".' using errcode = '22023'; end if;
  if v_from < v_today - 31 then raise exception 'Dá para analisar no máximo 31 dias para trás.' using errcode = '22023'; end if;
  f := (v_from::timestamp at time zone 'America/Sao_Paulo');
  t := least(((v_to + 1)::timestamp at time zone 'America/Sao_Paulo'), now());
end $$;
revoke all on function private.wa_ai_window(date, date) from public, anon, authenticated;

-- 9) Contagem para a tela ("X conversas para analisar"), antes de gastar.
create or replace function private.wa_ai_count_impl(p_client uuid, p_from date, p_to date, p_reavaliar boolean)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare w record;
begin
  if p_client is null or not private.wa_ai_can_run(p_client) then
    raise exception 'Só administrador, gestor ou o Account Manager do cliente podem pedir a análise.' using errcode = '42501';
  end if;
  select * into w from private.wa_ai_window(p_from, p_to);
  return (select count(*)::int from private.wa_ai_pending(p_client, w.f, w.t, coalesce(p_reavaliar, false), now()));
end $$;
revoke all on function private.wa_ai_count_impl(uuid, date, date, boolean) from public, anon, authenticated;

create or replace function public.wa_ai_count(p_client uuid, p_from date default null, p_to date default null, p_reavaliar boolean default false)
returns integer language sql stable security definer set search_path = '' as $$
  select private.wa_ai_count_impl(p_client, p_from, p_to, p_reavaliar)
$$;
revoke all on function public.wa_ai_count(uuid, date, date, boolean) from public, anon;
grant execute on function public.wa_ai_count(uuid, date, date, boolean) to authenticated;

-- 10) Botão "Analisar conversas agora" com período (substitui a versão só com o cliente; a chamada antiga continua valendo).
drop function public.wa_ai_run_now(uuid);
drop function private.wa_ai_run_now_impl(uuid);

create or replace function private.wa_ai_run_now_impl(p_client uuid, p_from date, p_to date, p_reavaliar boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_url text := (select value from private.app_settings where key = 'functions_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'sync_cron_secret');
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
  v_last timestamptz;
  v_id uuid;
  v_n integer;
  w record;
begin
  if p_client is null or not private.wa_ai_can_run(p_client) then
    raise exception 'Só administrador, gestor ou o Account Manager do cliente podem pedir a análise.' using errcode = '42501';
  end if;
  if not coalesce((select s.enabled and s.has_key from public.wa_ai_settings s where s.id), false) then
    raise exception 'A IA de vendas está desligada ou sem chave (Tracking → Configurações → IA de vendas sugeridas).' using errcode = '22023';
  end if;
  if not exists (select 1 from public.tracking_whatsapp_connections c where c.client_id = p_client and c.excluded_at is null
                  and c.enabled and c.store_messages and c.store_ack_at is not null and c.ai_suggest) then
    raise exception 'Este cliente não tem WhatsApp com "Guardar as conversas" e "IA sugere vendas" ligados.' using errcode = '22023';
  end if;
  if exists (select 1 from public.wa_ai_manual_runs r where r.client_id = p_client and r.status = 'rodando'
              and r.requested_at > now() - interval '30 minutes') then
    raise exception 'Já tem uma análise deste cliente em andamento. Espere terminar.' using errcode = '22023';
  end if;
  select max(requested_at) into v_last from public.wa_ai_manual_runs r where r.client_id = p_client;
  if v_last > now() - interval '10 minutes' then
    raise exception 'A IA já analisou este cliente há pouco. Tente de novo em % min.', greatest(1, ceil(extract(epoch from (v_last + interval '10 minutes' - now())) / 60)::int) using errcode = '22023';
  end if;
  if v_url is null or v_secret is null then
    raise exception 'O servidor da IA não está configurado.' using errcode = '22023';
  end if;
  if coalesce((select value from private.app_settings where key = 'wa_ai_manual_ativo'), '') <> 'sim' then
    raise exception 'A análise na hora ainda está sendo ligada. Tente mais tarde.' using errcode = '22023';
  end if;
  select * into w from private.wa_ai_window(p_from, p_to);
  v_n := (select count(*)::int from private.wa_ai_pending(p_client, w.f, w.t, coalesce(p_reavaliar, false), now()));
  if v_n = 0 then
    raise exception 'Nenhuma conversa para analisar nesse período: todas já foram lidas pela IA.' using errcode = '22023';
  end if;
  insert into public.wa_ai_manual_runs (client_id, requested_by, periodo_de, periodo_ate, reavaliar, pendentes)
  values (p_client, (select auth.uid()), coalesce(p_from, v_today - 2), coalesce(p_to, v_today), coalesce(p_reavaliar, false), v_n)
  returning id into v_id;
  perform net.http_post(
    url := v_url || '/wa-ai',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := jsonb_build_object('action', 'run', 'clientId', p_client, 'runId', v_id, 'from', w.f, 'to', w.t,
                               'reavaliar', coalesce(p_reavaliar, false), 'desde', now()),
    timeout_milliseconds := 120000);
  insert into public.audit_logs (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), 'wa_ai.manual', 'client', p_client::text,
          jsonb_build_object('run', v_id, 'de', coalesce(p_from, v_today - 2), 'ate', coalesce(p_to, v_today), 'reavaliar', coalesce(p_reavaliar, false), 'conversas', v_n));
  return v_id;
end $$;
revoke all on function private.wa_ai_run_now_impl(uuid, date, date, boolean) from public, anon, authenticated;

create or replace function public.wa_ai_run_now(p_client uuid, p_from date default null, p_to date default null, p_reavaliar boolean default false)
returns uuid language sql security definer set search_path = '' as $$ select private.wa_ai_run_now_impl(p_client, p_from, p_to, p_reavaliar) $$;
revoke all on function public.wa_ai_run_now(uuid, date, date, boolean) from public, anon;
grant execute on function public.wa_ai_run_now(uuid, date, date, boolean) to authenticated;

-- 11) As conversas já lidas hoje (rodada manual de 02/12 da Prata e Pérola) NÃO recebem marca aqui:
--     sem registro do que foi lido, a primeira rodada nova lê os últimos 3 dias uma vez e marca tudo.
