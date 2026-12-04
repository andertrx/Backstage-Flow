-- Etapa 59 (04/12/2026) — "Saldos acabando": painel no topo do Dashboard + pop-up de cobrança em horários configuráveis.
-- Pedido do Ander: ver num só lugar os clientes cujo saldo está acabando; pop-up pelo menos 2 vezes por dia até o pagamento cair.
--   * Configuração única da agência (liga/desliga, quantos dias de antecedência, horários). Só admin e gestor mudam.
--   * Cada pessoa tem o seu "já vi": o pop-up volta no próximo horário enquanto a conta continuar acabando.
--   * Quem aparece em cada lista continua sendo decidido pelo RLS de public.account_balances (Account Manager vê só os dele).
-- Nada de dado novo de saldo: a previsão vem da mesma regra de sempre (disponível ÷ gasto médio dos 2 dias anteriores).

-- 1) Configuração (uma linha).
create table public.saldo_aviso_config (
  id             smallint primary key default 1 check (id = 1),
  ligado         boolean not null default true,
  dias_antes     smallint not null default 2 check (dias_antes between 1 and 30),
  horarios       text[] not null default array['09:00', '15:00'] check (cardinality(horarios) between 1 and 6),
  atualizado_por uuid references auth.users (id) on delete set null,
  atualizado_em  timestamptz not null default now()
);
comment on table public.saldo_aviso_config is 'Etapa 59: regra do pop-up "Saldos acabando" (uma linha para a agência toda). Guardada para sempre; só se altera.';
create index saldo_aviso_config_atualizado_por_idx on public.saldo_aviso_config (atualizado_por);
alter table public.saldo_aviso_config enable row level security;
revoke all on table public.saldo_aviso_config from anon, authenticated;
insert into public.saldo_aviso_config (id) values (1);

-- 2) "Já vi": quando cada pessoa viu o aviso de cada conta pela última vez (uma linha por pessoa e conta, atualizada no lugar).
create table public.saldo_aviso_visto (
  user_id       uuid not null references auth.users (id) on delete cascade,
  ad_account_id uuid not null references public.ad_accounts (id) on delete cascade,
  visto_em      timestamptz not null default now(),
  primary key (user_id, ad_account_id)
);
comment on table public.saldo_aviso_visto is 'Etapa 59: quando cada pessoa viu o pop-up de saldo acabando de cada conta. Uma linha por pessoa e conta; some junto com a pessoa ou com a conta.';
create index saldo_aviso_visto_conta_idx on public.saldo_aviso_visto (ad_account_id);
alter table public.saldo_aviso_visto enable row level security;
revoke all on table public.saldo_aviso_visto from anon, authenticated;

-- 3) Ler a configuração (qualquer pessoa logada com acesso ao Dashboard).
create or replace function private.saldo_aviso_config_impl()
returns table (ligado boolean, dias_antes smallint, horarios text[])
language sql stable security definer set search_path = '' as $$
  select c.ligado, c.dias_antes, c.horarios from public.saldo_aviso_config c where c.id = 1 and (select auth.uid()) is not null
$$;
revoke all on function private.saldo_aviso_config_impl() from public, anon, authenticated;
grant execute on function private.saldo_aviso_config_impl() to authenticated;

create or replace function public.saldo_aviso_config()
returns table (ligado boolean, dias_antes smallint, horarios text[])
language sql stable security invoker set search_path = '' as $$ select * from private.saldo_aviso_config_impl() $$;
revoke all on function public.saldo_aviso_config() from public, anon;
grant execute on function public.saldo_aviso_config() to authenticated;

-- 4) Salvar a configuração: só administrador e gestor.
create or replace function private.saldo_aviso_salvar_impl(p_ligado boolean, p_dias integer, p_horarios text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_h text[];
begin
  if coalesce(private.current_user_role()::text, '') not in ('admin', 'gestor') then
    raise exception 'Só administrador e gestor mudam o aviso de saldo.' using errcode = '42501';
  end if;
  if p_dias is null or p_dias not between 1 and 30 then raise exception 'Escolha de 1 a 30 dias de antecedência.' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct x order by x), '{}') into v_h
    from unnest(coalesce(p_horarios, '{}')) x where x ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$';
  if cardinality(v_h) not between 1 and 6 then raise exception 'Informe de 1 a 6 horários válidos (ex.: 09:00).' using errcode = '22023'; end if;
  update public.saldo_aviso_config
     set ligado = coalesce(p_ligado, true), dias_antes = p_dias, horarios = v_h, atualizado_por = (select auth.uid()), atualizado_em = now()
   where id = 1;
  insert into public.audit_logs (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), 'saldo_aviso.salvar', 'saldo_aviso_config', '1',
          jsonb_build_object('ligado', coalesce(p_ligado, true), 'dias_antes', p_dias, 'horarios', v_h));
end $$;
revoke all on function private.saldo_aviso_salvar_impl(boolean, integer, text[]) from public, anon, authenticated;
grant execute on function private.saldo_aviso_salvar_impl(boolean, integer, text[]) to authenticated;

create or replace function public.saldo_aviso_salvar(p_ligado boolean, p_dias integer, p_horarios text[])
returns void language sql security invoker set search_path = '' as $$ select private.saldo_aviso_salvar_impl(p_ligado, p_dias, p_horarios) $$;
revoke all on function public.saldo_aviso_salvar(boolean, integer, text[]) from public, anon;
grant execute on function public.saldo_aviso_salvar(boolean, integer, text[]) to authenticated;

-- 5) Meu "já vi": listar e marcar (só das contas que a pessoa pode ver pelo saldo).
create or replace function private.saldo_aviso_visto_lista_impl()
returns table (ad_account_id uuid, visto_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.ad_account_id, v.visto_em from public.saldo_aviso_visto v where v.user_id = (select auth.uid())
$$;
revoke all on function private.saldo_aviso_visto_lista_impl() from public, anon, authenticated;
grant execute on function private.saldo_aviso_visto_lista_impl() to authenticated;

create or replace function public.saldo_aviso_visto_lista()
returns table (ad_account_id uuid, visto_em timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.saldo_aviso_visto_lista_impl() $$;
revoke all on function public.saldo_aviso_visto_lista() from public, anon;
grant execute on function public.saldo_aviso_visto_lista() to authenticated;

create or replace function private.saldo_aviso_visto_marcar_impl(p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Entre para continuar.' using errcode = '42501'; end if;
  -- Só contas que a pessoa enxerga no saldo (o RLS de account_balances decide; aqui basta existir e estar ativa).
  insert into public.saldo_aviso_visto (user_id, ad_account_id, visto_em)
  select (select auth.uid()), a.id, now()
    from public.ad_accounts a
   where a.id = any (coalesce(p_ids, '{}')) and cardinality(coalesce(p_ids, '{}')) <= 200
  on conflict (user_id, ad_account_id) do update set visto_em = excluded.visto_em;
end $$;
revoke all on function private.saldo_aviso_visto_marcar_impl(uuid[]) from public, anon, authenticated;
grant execute on function private.saldo_aviso_visto_marcar_impl(uuid[]) to authenticated;

create or replace function public.saldo_aviso_visto_marcar(p_ids uuid[])
returns void language sql security invoker set search_path = '' as $$ select private.saldo_aviso_visto_marcar_impl(p_ids) $$;
revoke all on function public.saldo_aviso_visto_marcar(uuid[]) from public, anon;
grant execute on function public.saldo_aviso_visto_marcar(uuid[]) to authenticated;
