-- Etapa 63.1 (05/12/2026) — Contrato de cada cliente (fee mensal, vencimento, vigência, reajuste, situação).
-- Decisões do Ander: valores visíveis SÓ para o administrador; o painel "Financeiro" (63.3) entra no menu em Visão geral, depois de Clientes.
--   * Trocar o contrato cria uma nova versão; a anterior fica "substituída" no histórico (nada é apagado).
--   * Encerrar pede a data e o motivo da saída (lista em contrato_motivos_saida).
--   * Um cliente tem no máximo um contrato vigente (ativo ou pausado) por vez.
--   * Este dinheiro é o que o cliente paga à agência. NÃO se mistura com o saldo das contas de anúncio.

-- 1) Motivos da saída (lista configurável; começa com os mais comuns)
create table public.contrato_motivos_saida (
  id         text primary key check (id ~ '^[a-z0-9_]{2,40}$'),
  nome       text not null check (char_length(btrim(nome)) between 2 and 80),
  posicao    integer not null default 0,
  ativo      boolean not null default true,
  created_at timestamptz not null default now()
);
comment on table public.contrato_motivos_saida is 'Etapa 63.1: motivos de saída (encerramento de contrato). Desativar em vez de apagar; guardado para sempre.';
alter table public.contrato_motivos_saida enable row level security;
revoke all on table public.contrato_motivos_saida from anon, authenticated;
insert into public.contrato_motivos_saida (id, nome, posicao) values
  ('resultado', 'Resultado abaixo do esperado', 1),
  ('preco', 'Preço / corte de custos', 2),
  ('outra_agencia', 'Foi para outra agência', 3),
  ('internalizou', 'Passou a fazer internamente', 4),
  ('pausa_negocio', 'Pausou ou fechou o negócio', 5),
  ('atendimento', 'Insatisfação com o atendimento', 6),
  ('outro', 'Outro', 99);

-- 2) Contratos (uma linha por versão)
create table public.cliente_contratos (
  id                  uuid primary key default gen_random_uuid(),
  cliente_id          uuid not null references public.clients (id),
  fee_mensal          numeric(12, 2) not null check (fee_mensal > 0 and fee_mensal < 10000000),
  moeda               text not null default 'BRL' check (moeda in ('BRL', 'USD')),
  dia_vencimento      smallint not null check (dia_vencimento between 1 and 28),
  inicio              date not null,
  fim                 date check (fim is null or fim >= inicio),
  renovacao_automatica boolean not null default true,
  reajuste_em         date,
  reajuste_obs        text check (reajuste_obs is null or char_length(reajuste_obs) <= 200),
  observacao          text check (observacao is null or char_length(observacao) <= 500),
  situacao            text not null default 'ativo' check (situacao in ('ativo', 'pausado', 'encerrado', 'substituido')),
  encerrado_em        date,
  motivo_saida_id     text references public.contrato_motivos_saida (id),
  motivo_obs          text check (motivo_obs is null or char_length(motivo_obs) <= 300),
  substituido_por     uuid references public.cliente_contratos (id),
  criado_por          uuid references auth.users (id) on delete set null,
  created_at          timestamptz not null default now(),
  atualizado_por      uuid references auth.users (id) on delete set null,
  atualizado_em       timestamptz not null default now(),
  check (situacao <> 'encerrado' or (encerrado_em is not null and motivo_saida_id is not null))
);
comment on table public.cliente_contratos is 'Etapa 63.1: contrato do cliente com a agência (fee mensal, vencimento, vigência). Uma linha por versão; nada é apagado (substituído/encerrado). Guardado para sempre. Só o administrador vê.';
create unique index cliente_contratos_vigente_uq on public.cliente_contratos (cliente_id) where situacao in ('ativo', 'pausado');
create index cliente_contratos_cliente_idx on public.cliente_contratos (cliente_id, created_at desc);
create index cliente_contratos_motivo_idx on public.cliente_contratos (motivo_saida_id);
create index cliente_contratos_substituido_idx on public.cliente_contratos (substituido_por);
create index cliente_contratos_criado_por_idx on public.cliente_contratos (criado_por);
create index cliente_contratos_atualizado_por_idx on public.cliente_contratos (atualizado_por);
alter table public.cliente_contratos enable row level security;
revoke all on table public.cliente_contratos from anon, authenticated;

-- Só o administrador
create or replace function private.contrato_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(private.current_user_role()::text, '') <> 'admin' then
    raise exception 'Só o administrador vê e mexe em contratos.' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.contrato_admin() from public, anon, authenticated;

-- 3) Ler: contrato vigente + histórico do cliente (mais novo primeiro)
create or replace function private.contrato_lista_impl(p_cliente uuid)
returns table (id uuid, fee_mensal numeric, moeda text, dia_vencimento smallint, inicio date, fim date, renovacao_automatica boolean,
               reajuste_em date, reajuste_obs text, observacao text, situacao text, encerrado_em date, motivo_saida text, motivo_obs text,
               criado_por_nome text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.contrato_admin();
  return query
    select c.id, c.fee_mensal, c.moeda, c.dia_vencimento, c.inicio, c.fim, c.renovacao_automatica, c.reajuste_em, c.reajuste_obs, c.observacao,
           c.situacao, c.encerrado_em, m.nome, c.motivo_obs, p.full_name, c.created_at
      from public.cliente_contratos c
      left join public.contrato_motivos_saida m on m.id = c.motivo_saida_id
      left join public.profiles p on p.id = c.criado_por
     where c.cliente_id = p_cliente
     order by (c.situacao in ('ativo', 'pausado')) desc, c.created_at desc;
end;
$$;
revoke all on function private.contrato_lista_impl(uuid) from public, anon, authenticated;
grant execute on function private.contrato_lista_impl(uuid) to authenticated;

create or replace function private.contrato_motivos_impl()
returns table (id text, nome text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.contrato_admin();
  return query select m.id, m.nome from public.contrato_motivos_saida m where m.ativo order by m.posicao, m.nome;
end;
$$;
revoke all on function private.contrato_motivos_impl() from public, anon, authenticated;
grant execute on function private.contrato_motivos_impl() to authenticated;

-- 4) Salvar: cria uma versão nova; a vigente (se houver) vira "substituída"
create or replace function private.contrato_salvar_impl(p_cliente uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_old public.cliente_contratos;
  v_id uuid;
  v_fee numeric;
  v_dia int;
  v_inicio date;
  v_fim date;
  v_reaj date;
begin
  perform private.contrato_admin();
  if not exists (select 1 from public.clients where id = p_cliente and excluded_at is null) then
    raise exception 'Cliente não encontrado.' using errcode = 'P0002';
  end if;
  begin
    v_fee := nullif(p ->> 'fee_mensal', '')::numeric;
    v_dia := nullif(p ->> 'dia_vencimento', '')::int;
    v_inicio := nullif(p ->> 'inicio', '')::date;
    v_fim := nullif(p ->> 'fim', '')::date;
    v_reaj := nullif(p ->> 'reajuste_em', '')::date;
  exception when others then
    raise exception 'Confira os números e as datas do contrato.' using errcode = '22023';
  end;
  if v_fee is null or v_fee <= 0 or v_fee >= 10000000 then raise exception 'Informe o valor mensal (maior que zero).' using errcode = '22023'; end if;
  if v_dia is null or v_dia not between 1 and 28 then raise exception 'Escolha o dia de vencimento entre 1 e 28.' using errcode = '22023'; end if;
  if v_inicio is null then raise exception 'Informe o início do contrato.' using errcode = '22023'; end if;
  if v_fim is not null and v_fim < v_inicio then raise exception 'O fim não pode ser antes do início.' using errcode = '22023'; end if;
  if coalesce(p ->> 'moeda', 'BRL') not in ('BRL', 'USD') then raise exception 'Moeda inválida.' using errcode = '22023'; end if;
  if char_length(coalesce(p ->> 'reajuste_obs', '')) > 200 or char_length(coalesce(p ->> 'observacao', '')) > 500 then
    raise exception 'Texto grande demais (reajuste até 200 letras; observação até 500).' using errcode = '22023';
  end if;

  select * into v_old from public.cliente_contratos where cliente_id = p_cliente and situacao in ('ativo', 'pausado') for update;
  if v_old.id is not null then
    update public.cliente_contratos set situacao = 'substituido', atualizado_por = (select auth.uid()), atualizado_em = now() where id = v_old.id;
  end if;
  insert into public.cliente_contratos (cliente_id, fee_mensal, moeda, dia_vencimento, inicio, fim, renovacao_automatica, reajuste_em, reajuste_obs,
                                        observacao, situacao, criado_por, atualizado_por)
  values (p_cliente, round(v_fee, 2), coalesce(p ->> 'moeda', 'BRL'), v_dia, v_inicio, v_fim, coalesce((p ->> 'renovacao_automatica')::boolean, true), v_reaj,
          nullif(btrim(coalesce(p ->> 'reajuste_obs', '')), ''), nullif(btrim(coalesce(p ->> 'observacao', '')), ''),
          case when v_old.situacao = 'pausado' then 'pausado' else 'ativo' end, (select auth.uid()), (select auth.uid()))
  returning id into v_id;
  if v_old.id is not null then update public.cliente_contratos set substituido_por = v_id where id = v_old.id; end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), case when v_old.id is null then 'contrato.criar' else 'contrato.trocar' end, 'cliente_contratos', v_id::text,
          jsonb_build_object('cliente_id', p_cliente, 'fee_mensal', round(v_fee, 2), 'moeda', coalesce(p ->> 'moeda', 'BRL'),
                             'fee_anterior', v_old.fee_mensal, 'dia_vencimento', v_dia));
  return v_id;
end;
$$;
revoke all on function private.contrato_salvar_impl(uuid, jsonb) from public, anon, authenticated;
grant execute on function private.contrato_salvar_impl(uuid, jsonb) to authenticated;

-- 5) Pausar / retomar
create or replace function private.contrato_pausar_impl(p_id uuid, p_pausar boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.cliente_contratos;
begin
  perform private.contrato_admin();
  select * into c from public.cliente_contratos where id = p_id and situacao in ('ativo', 'pausado');
  if c.id is null then raise exception 'Contrato vigente não encontrado.' using errcode = 'P0002'; end if;
  if (c.situacao = 'pausado') = coalesce(p_pausar, false) then return; end if;
  update public.cliente_contratos set situacao = case when p_pausar then 'pausado' else 'ativo' end, atualizado_por = (select auth.uid()), atualizado_em = now()
   where id = p_id;
  insert into public.audit_logs (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), case when p_pausar then 'contrato.pausar' else 'contrato.retomar' end, 'cliente_contratos', p_id::text, jsonb_build_object('cliente_id', c.cliente_id));
end;
$$;
revoke all on function private.contrato_pausar_impl(uuid, boolean) from public, anon, authenticated;
grant execute on function private.contrato_pausar_impl(uuid, boolean) to authenticated;

-- 6) Encerrar (data + motivo)
create or replace function private.contrato_encerrar_impl(p_id uuid, p_data date, p_motivo text, p_obs text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.cliente_contratos;
begin
  perform private.contrato_admin();
  select * into c from public.cliente_contratos where id = p_id and situacao in ('ativo', 'pausado');
  if c.id is null then raise exception 'Contrato vigente não encontrado.' using errcode = 'P0002'; end if;
  if p_data is null or p_data < c.inicio then raise exception 'A data de encerramento não pode ser antes do início do contrato.' using errcode = '22023'; end if;
  if not exists (select 1 from public.contrato_motivos_saida where id = p_motivo and ativo) then raise exception 'Escolha o motivo da saída.' using errcode = '22023'; end if;
  if char_length(coalesce(p_obs, '')) > 300 then raise exception 'A observação pode ter até 300 letras.' using errcode = '22023'; end if;
  update public.cliente_contratos
     set situacao = 'encerrado', encerrado_em = p_data, motivo_saida_id = p_motivo, motivo_obs = nullif(btrim(coalesce(p_obs, '')), ''),
         atualizado_por = (select auth.uid()), atualizado_em = now()
   where id = p_id;
  insert into public.audit_logs (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), 'contrato.encerrar', 'cliente_contratos', p_id::text, jsonb_build_object('cliente_id', c.cliente_id, 'encerrado_em', p_data, 'motivo', p_motivo));
end;
$$;
revoke all on function private.contrato_encerrar_impl(uuid, date, text, text) from public, anon, authenticated;
grant execute on function private.contrato_encerrar_impl(uuid, date, text, text) to authenticated;

-- Funções públicas finas
create or replace function public.contrato_lista(p_cliente uuid)
returns table (id uuid, fee_mensal numeric, moeda text, dia_vencimento smallint, inicio date, fim date, renovacao_automatica boolean,
               reajuste_em date, reajuste_obs text, observacao text, situacao text, encerrado_em date, motivo_saida text, motivo_obs text,
               criado_por_nome text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.contrato_lista_impl(p_cliente) $$;
create or replace function public.contrato_motivos()
returns table (id text, nome text) language sql stable security invoker set search_path = '' as $$ select * from private.contrato_motivos_impl() $$;
create or replace function public.contrato_salvar(p_cliente uuid, p jsonb)
returns uuid language sql security invoker set search_path = '' as $$ select private.contrato_salvar_impl(p_cliente, p) $$;
create or replace function public.contrato_pausar(p_id uuid, p_pausar boolean)
returns void language sql security invoker set search_path = '' as $$ select private.contrato_pausar_impl(p_id, p_pausar) $$;
create or replace function public.contrato_encerrar(p_id uuid, p_data date, p_motivo text, p_obs text default null)
returns void language sql security invoker set search_path = '' as $$ select private.contrato_encerrar_impl(p_id, p_data, p_motivo, p_obs) $$;
revoke all on function public.contrato_lista(uuid) from public, anon;
revoke all on function public.contrato_motivos() from public, anon;
revoke all on function public.contrato_salvar(uuid, jsonb) from public, anon;
revoke all on function public.contrato_pausar(uuid, boolean) from public, anon;
revoke all on function public.contrato_encerrar(uuid, date, text, text) from public, anon;
grant execute on function public.contrato_lista(uuid) to authenticated;
grant execute on function public.contrato_motivos() to authenticated;
grant execute on function public.contrato_salvar(uuid, jsonb) to authenticated;
grant execute on function public.contrato_pausar(uuid, boolean) to authenticated;
grant execute on function public.contrato_encerrar(uuid, date, text, text) to authenticated;
