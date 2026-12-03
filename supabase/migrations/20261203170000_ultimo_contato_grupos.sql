-- Etapa 56 (03/12/2026) — Último contato com o cliente, pelos grupos de WhatsApp ligados a clientes.
-- Decisões do Ander:
--   * Só os grupos ligados a clientes (wa_grupos). Grupo ligado depois entra sozinho.
--   * "Você" = o número da agência (fromMe). "Time" = números da equipe cadastrados (contam como contato, mas aparecem como time).
--     Qualquer outro participante = cliente.
--   * Relatórios automáticos (wa_disparos) NÃO contam.
--   * Cores (calculadas na tela): até 2 dias verde, 3–4 amarelo, 5+ vermelho.
-- Privacidade: dos grupos entra SÓ a data e o lado. Nunca texto, nome ou telefone de quem mandou; nada vai para log.

-- 1) Números da equipe da agência: só os 8 últimos dígitos (o suficiente para reconhecer; o número inteiro não é guardado).
create table public.wa_equipe_numeros (
  id           uuid primary key default gen_random_uuid(),
  nome         text not null check (char_length(btrim(nome)) between 1 and 80),
  cauda        text not null check (cauda ~ '^[0-9]{8}$'),
  criado_por   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  arquivado_em timestamptz
);
comment on table public.wa_equipe_numeros is 'Etapa 56: números da equipe da agência (só os 8 últimos dígitos) para o "último contato" reconhecer mensagens do time nos grupos. Arquivar em vez de apagar.';
create unique index wa_equipe_numeros_cauda_ativa on public.wa_equipe_numeros (cauda) where arquivado_em is null;
create index wa_equipe_numeros_criado_por_idx on public.wa_equipe_numeros (criado_por);
alter table public.wa_equipe_numeros enable row level security;
revoke all on table public.wa_equipe_numeros from anon, authenticated;
grant select on table public.wa_equipe_numeros to authenticated;
create policy wa_equipe_numeros_select on public.wa_equipe_numeros for select to authenticated
  using (coalesce(private.current_user_role()::text, '') in ('admin', 'gestor'));

-- 2) Último contato por grupo de cliente: uma linha por (cliente, grupo), atualizada no lugar. Sem texto, sem histórico.
create table public.wa_grupo_contato (
  cliente_id        uuid not null references public.clients (id),
  grupo_id          text not null check (grupo_id ~ '^[0-9A-Za-z._-]{5,60}@g\.us$'),
  ultima_voce_em    timestamptz,
  ultima_time_em    timestamptz,
  ultima_cliente_em timestamptz,
  atualizado_em     timestamptz not null default now(),
  primary key (cliente_id, grupo_id)
);
comment on table public.wa_grupo_contato is 'Etapa 56: data da última mensagem de cada lado (você, time da agência, cliente) nos grupos ligados a clientes. Sem texto, nome ou telefone. Uma linha por grupo; guardada enquanto existir o vínculo.';
alter table public.wa_grupo_contato enable row level security;
revoke all on table public.wa_grupo_contato from anon, authenticated;

-- Quem vê o último contato de um cliente: administrador, gestor ou o Account Manager do cliente.
create or replace function private.cliente_contato_pode_ver(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.current_user_role()::text, '') in ('admin', 'gestor')
      or exists (select 1 from public.ops_client_ops o where o.client_id = p_client and o.am_user_id = (select auth.uid()))
$$;
revoke all on function private.cliente_contato_pode_ver(uuid) from public, anon;
grant execute on function private.cliente_contato_pode_ver(uuid) to authenticated;

grant select on table public.wa_grupo_contato to authenticated;
create policy wa_grupo_contato_select on public.wa_grupo_contato for select to authenticated
  using ((select private.cliente_contato_pode_ver(cliente_id)));

-- 3) Chave dos avisos (webhook) do número da agência para a função wa-grupos-contato. Fica só no cofre.
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'wa_grupos_webhook_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'wa_grupos_webhook_key', 'Etapa 56: chave dos avisos do WhatsApp da agência (último contato).');
  end if;
end $$;

create or replace function public.wa_grupo_contato_chave_ok(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_key, '') <> '' and p_key = (select decrypted_secret from vault.decrypted_secrets where name = 'wa_grupos_webhook_key')
$$;
revoke all on function public.wa_grupo_contato_chave_ok(text) from public, anon, authenticated;
grant execute on function public.wa_grupo_contato_chave_ok(text) to service_role;

-- A função precisa da chave para configurar o aviso no servidor de WhatsApp (só o servidor lê).
create or replace function public.wa_grupo_contato_chave()
returns text language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'wa_grupos_webhook_key'
$$;
revoke all on function public.wa_grupo_contato_chave() from public, anon, authenticated;
grant execute on function public.wa_grupo_contato_chave() to service_role;

-- 4) Registrar uma mensagem de grupo (só o servidor). Entrada: grupo, data, se foi o número da agência, e os 8 últimos dígitos de quem mandou (se houver).
--    Grupo que não está ligado a um cliente ativo: ignora (nada é gravado).
create or replace function public.wa_grupo_contato_registrar(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_grupo text := p ->> 'grupo_id';
  v_at timestamptz;
  v_me boolean := coalesce((p ->> 'from_me')::boolean, false);
  v_cauda text := nullif(p ->> 'cauda', '');
  v_lado text;
  g record;
  v_n int := 0;
begin
  if v_grupo is null or v_grupo !~ '^[0-9A-Za-z._-]{5,60}@g\.us$' then return 'invalido'; end if;
  begin v_at := (p ->> 'at')::timestamptz; exception when others then return 'invalido'; end;
  if v_at is null or v_at > now() + interval '5 minutes' or v_at < now() - interval '60 days' then return 'fora_do_prazo'; end if;
  if v_cauda is not null and v_cauda !~ '^[0-9]{8}$' then v_cauda := null; end if;

  -- Relatório automático: mensagem nossa que saiu junto (3 min) com um disparo da fila para este grupo.
  if v_me and exists (select 1 from public.wa_disparos d where d.grupo_id = v_grupo and d.status in ('enviando', 'enviado')
                        and coalesce(d.enviado_em, d.atualizado_em) between v_at - interval '3 minutes' and v_at + interval '3 minutes') then
    return 'automatico';
  end if;

  v_lado := case when v_me then 'voce'
                 when v_cauda is not null and exists (select 1 from public.wa_equipe_numeros e where e.cauda = v_cauda and e.arquivado_em is null) then 'time'
                 else 'cliente' end;

  for g in select w.cliente_id from public.wa_grupos w join public.clients c on c.id = w.cliente_id
            where w.grupo_id = v_grupo and w.desvinculado_em is null and c.status = 'ativo' loop
    insert into public.wa_grupo_contato as t (cliente_id, grupo_id, ultima_voce_em, ultima_time_em, ultima_cliente_em, atualizado_em)
    values (g.cliente_id, v_grupo,
            case when v_lado = 'voce' then v_at end, case when v_lado = 'time' then v_at end, case when v_lado = 'cliente' then v_at end, now())
    on conflict (cliente_id, grupo_id) do update set
      ultima_voce_em    = greatest(t.ultima_voce_em, excluded.ultima_voce_em),
      ultima_time_em    = greatest(t.ultima_time_em, excluded.ultima_time_em),
      ultima_cliente_em = greatest(t.ultima_cliente_em, excluded.ultima_cliente_em),
      atualizado_em     = now();
    v_n := v_n + 1;
  end loop;
  return case when v_n = 0 then 'grupo_fora' else v_lado end;
end $$;
revoke all on function public.wa_grupo_contato_registrar(jsonb) from public, anon, authenticated;
grant execute on function public.wa_grupo_contato_registrar(jsonb) to service_role;

-- 5) Lista para a tela: cada cliente ativo com grupo ligado (inclusive os ligados depois), que a pessoa pode ver.
create or replace function private.grupo_contato_lista_impl()
returns table (cliente_id uuid, cliente_nome text, grupo_nome text, ultima_voce_em timestamptz, ultima_time_em timestamptz,
               ultima_cliente_em timestamptz, desde timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, w.grupo_nome, t.ultima_voce_em, t.ultima_time_em, t.ultima_cliente_em,
         greatest(w.created_at, (select value from private.app_settings where key = 'grupo_contato_desde')::timestamptz)
    from public.wa_grupos w
    join public.clients c on c.id = w.cliente_id and c.status = 'ativo'
    left join public.wa_grupo_contato t on t.cliente_id = w.cliente_id and t.grupo_id = w.grupo_id
   where w.desvinculado_em is null and private.cliente_contato_pode_ver(c.id)
   order by c.name
$$;
revoke all on function private.grupo_contato_lista_impl() from public, anon, authenticated;
grant execute on function private.grupo_contato_lista_impl() to authenticated;

create or replace function public.grupo_contato_lista()
returns table (cliente_id uuid, cliente_nome text, grupo_nome text, ultima_voce_em timestamptz, ultima_time_em timestamptz,
               ultima_cliente_em timestamptz, desde timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.grupo_contato_lista_impl() $$;
revoke all on function public.grupo_contato_lista() from public, anon;
grant execute on function public.grupo_contato_lista() to authenticated;

-- 6) Números da equipe: só o administrador cadastra ou arquiva. O número inteiro nunca é guardado.
create or replace function private.wa_equipe_numero_salvar_impl(p_nome text, p_telefone text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_dig text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'); v_id uuid;
begin
  if coalesce(private.current_user_role()::text, '') <> 'admin' then
    raise exception 'Só o administrador cadastra os números da equipe.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_nome, ''))) not between 1 and 80 then raise exception 'Informe o nome (até 80 letras).' using errcode = '22023'; end if;
  if char_length(v_dig) not between 10 and 15 then raise exception 'Informe o telefone com DDD (ex.: 67 99999-9999).' using errcode = '22023'; end if;
  if exists (select 1 from public.wa_equipe_numeros where cauda = right(v_dig, 8) and arquivado_em is null) then
    raise exception 'Este número já está cadastrado.' using errcode = '23505';
  end if;
  insert into public.wa_equipe_numeros (nome, cauda, criado_por) values (btrim(p_nome), right(v_dig, 8), (select auth.uid())) returning id into v_id;
  insert into public.audit_logs (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), 'wa_equipe.numero_salvar', 'wa_equipe_numeros', v_id::text, jsonb_build_object('nome', btrim(p_nome), 'final', right(v_dig, 4)));
  return v_id;
end $$;
revoke all on function private.wa_equipe_numero_salvar_impl(text, text) from public, anon, authenticated;
grant execute on function private.wa_equipe_numero_salvar_impl(text, text) to authenticated;

create or replace function public.wa_equipe_numero_salvar(p_nome text, p_telefone text)
returns uuid language sql security invoker set search_path = '' as $$ select private.wa_equipe_numero_salvar_impl(p_nome, p_telefone) $$;
revoke all on function public.wa_equipe_numero_salvar(text, text) from public, anon;
grant execute on function public.wa_equipe_numero_salvar(text, text) to authenticated;

create or replace function private.wa_equipe_numero_arquivar_impl(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(private.current_user_role()::text, '') <> 'admin' then
    raise exception 'Só o administrador mexe nos números da equipe.' using errcode = '42501';
  end if;
  update public.wa_equipe_numeros set arquivado_em = now() where id = p_id and arquivado_em is null;
  if not found then raise exception 'Número não encontrado.' using errcode = 'P0002'; end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), 'wa_equipe.numero_arquivar', 'wa_equipe_numeros', p_id::text, '{}'::jsonb);
end $$;
revoke all on function private.wa_equipe_numero_arquivar_impl(uuid) from public, anon, authenticated;
grant execute on function private.wa_equipe_numero_arquivar_impl(uuid) to authenticated;

create or replace function public.wa_equipe_numero_arquivar(p_id uuid)
returns void language sql security invoker set search_path = '' as $$ select private.wa_equipe_numero_arquivar_impl(p_id) $$;
revoke all on function public.wa_equipe_numero_arquivar(uuid) from public, anon;
grant execute on function public.wa_equipe_numero_arquivar(uuid) to authenticated;
