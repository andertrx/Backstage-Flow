-- Etapa 62.4 (05/12/2026) — Checklist dentro da tarefa, estilo ClickUp: itens simples (sem responsável e sem prazo) para passos pequenos.
-- Decisão do Ander (plano 62.0): subtarefa continua com um nível só; os passos pequenos vão na checklist.
--   * Quem vê a tarefa vê a checklist. Marcar/desmarcar: quem pode mudar o status (ops.cards.move ou ops.tasks.edit).
--     Criar, renomear, tirar e reordenar itens: quem pode editar a tarefa (ops.tasks.edit). Tarefa arquivada: só leitura.
--   * Nada é apagado: "tirar" arquiva o item. Cada mudança vai para o histórico da tarefa.
--   * A checklist NÃO impede finalizar a tarefa (como no ClickUp); só mostra o progresso.

create table public.ops_task_checklist (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references public.ops_tasks (id) on delete cascade,
  texto         text not null check (char_length(btrim(texto)) between 1 and 200),
  feito         boolean not null default false,
  feito_em      timestamptz,
  feito_por     uuid references auth.users (id) on delete set null,
  posicao       integer not null default 0,
  criado_por    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  arquivado_em  timestamptz,
  arquivado_por uuid references auth.users (id) on delete set null
);
comment on table public.ops_task_checklist is 'Etapa 62.4: itens de checklist da tarefa (passos pequenos, sem responsável nem prazo). Arquivar em vez de apagar; guardados enquanto a tarefa existir.';
create index ops_task_checklist_task_idx on public.ops_task_checklist (task_id, posicao) where arquivado_em is null;
create index ops_task_checklist_feito_por_idx on public.ops_task_checklist (feito_por);
create index ops_task_checklist_criado_por_idx on public.ops_task_checklist (criado_por);
create index ops_task_checklist_arquivado_por_idx on public.ops_task_checklist (arquivado_por);
alter table public.ops_task_checklist enable row level security;
revoke all on table public.ops_task_checklist from anon, authenticated;

-- Confere a tarefa (visível e não arquivada) e a permissão pedida. Devolve a tarefa.
create or replace function private.ops_checklist_task(p_task uuid, p_editar boolean)
returns public.ops_tasks language plpgsql stable security definer set search_path = '' as $$
declare t public.ops_tasks;
begin
  select * into t from public.ops_tasks where id = p_task;
  if t.id is null or t.deleted_at is not null or not private.ops_task_visible(p_task) then
    raise exception 'Tarefa não encontrada.' using errcode = '22023';
  end if;
  if t.archived_at is not null then raise exception 'Tarefa arquivada: desarquive para mexer na checklist.' using errcode = '22023'; end if;
  if p_editar then
    if not private.ops_can('ops.tasks.edit') then raise exception 'Você não tem permissão para editar a checklist desta tarefa.' using errcode = '42501'; end if;
  elsif not (private.ops_can('ops.cards.move') or private.ops_can('ops.tasks.edit')) then
    raise exception 'Você não tem permissão para marcar a checklist desta tarefa.' using errcode = '42501';
  end if;
  return t;
end;
$$;
revoke all on function private.ops_checklist_task(uuid, boolean) from public, anon, authenticated;

-- 1) Ler (quem vê a tarefa)
create or replace function private.ops_checklist_lista_impl(p_task uuid)
returns table (id uuid, texto text, feito boolean, feito_em timestamptz, feito_por_nome text, posicao integer)
language sql stable security definer set search_path = '' as $$
  select c.id, c.texto, c.feito, c.feito_em, p.full_name, c.posicao
    from public.ops_task_checklist c
    join public.ops_tasks t on t.id = c.task_id and t.deleted_at is null
    left join public.profiles p on p.id = c.feito_por
   where c.task_id = p_task and c.arquivado_em is null and private.ops_task_visible(p_task)
   order by c.posicao, c.created_at
$$;
revoke all on function private.ops_checklist_lista_impl(uuid) from public, anon, authenticated;
grant execute on function private.ops_checklist_lista_impl(uuid) to authenticated;

-- 2) Adicionar
create or replace function private.ops_checklist_adicionar_impl(p_task uuid, p_texto text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.ops_tasks; v_id uuid; v_txt text := btrim(coalesce(p_texto, ''));
begin
  t := private.ops_checklist_task(p_task, true);
  if char_length(v_txt) not between 1 and 200 then raise exception 'Escreva o item (até 200 letras).' using errcode = '22023'; end if;
  if (select count(*) from public.ops_task_checklist where task_id = p_task and arquivado_em is null) >= 100 then
    raise exception 'A checklist pode ter até 100 itens.' using errcode = '22023';
  end if;
  insert into public.ops_task_checklist (task_id, texto, posicao, criado_por)
  values (p_task, v_txt, coalesce((select max(posicao) from public.ops_task_checklist where task_id = p_task and arquivado_em is null), 0) + 1, (select auth.uid()))
  returning id into v_id;
  perform private.ops_log(p_task, t.client_id, 'tarefa.checklist_incluido', null, jsonb_build_object('item', v_txt));
  return v_id;
end;
$$;
revoke all on function private.ops_checklist_adicionar_impl(uuid, text) from public, anon, authenticated;
grant execute on function private.ops_checklist_adicionar_impl(uuid, text) to authenticated;

-- 3) Marcar / desmarcar
create or replace function private.ops_checklist_marcar_impl(p_item uuid, p_feito boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.ops_task_checklist; t public.ops_tasks;
begin
  select * into c from public.ops_task_checklist where id = p_item and arquivado_em is null;
  if c.id is null then raise exception 'Item não encontrado.' using errcode = 'P0002'; end if;
  t := private.ops_checklist_task(c.task_id, false);
  if c.feito = coalesce(p_feito, false) then return; end if;
  update public.ops_task_checklist
     set feito = coalesce(p_feito, false),
         feito_em = case when coalesce(p_feito, false) then now() end,
         feito_por = case when coalesce(p_feito, false) then (select auth.uid()) end
   where id = p_item;
  perform private.ops_log(c.task_id, t.client_id, case when p_feito then 'tarefa.checklist_feito' else 'tarefa.checklist_reaberto' end, null, jsonb_build_object('item', c.texto));
end;
$$;
revoke all on function private.ops_checklist_marcar_impl(uuid, boolean) from public, anon, authenticated;
grant execute on function private.ops_checklist_marcar_impl(uuid, boolean) to authenticated;

-- 4) Renomear
create or replace function private.ops_checklist_renomear_impl(p_item uuid, p_texto text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.ops_task_checklist; t public.ops_tasks; v_txt text := btrim(coalesce(p_texto, ''));
begin
  select * into c from public.ops_task_checklist where id = p_item and arquivado_em is null;
  if c.id is null then raise exception 'Item não encontrado.' using errcode = 'P0002'; end if;
  t := private.ops_checklist_task(c.task_id, true);
  if char_length(v_txt) not between 1 and 200 then raise exception 'Escreva o item (até 200 letras).' using errcode = '22023'; end if;
  if v_txt = c.texto then return; end if;
  update public.ops_task_checklist set texto = v_txt where id = p_item;
  perform private.ops_log(c.task_id, t.client_id, 'tarefa.checklist_renomeado', jsonb_build_object('item', c.texto), jsonb_build_object('item', v_txt));
end;
$$;
revoke all on function private.ops_checklist_renomear_impl(uuid, text) from public, anon, authenticated;
grant execute on function private.ops_checklist_renomear_impl(uuid, text) to authenticated;

-- 5) Tirar (arquiva; continua guardado)
create or replace function private.ops_checklist_arquivar_impl(p_item uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.ops_task_checklist; t public.ops_tasks;
begin
  select * into c from public.ops_task_checklist where id = p_item and arquivado_em is null;
  if c.id is null then raise exception 'Item não encontrado.' using errcode = 'P0002'; end if;
  t := private.ops_checklist_task(c.task_id, true);
  update public.ops_task_checklist set arquivado_em = now(), arquivado_por = (select auth.uid()) where id = p_item;
  perform private.ops_log(c.task_id, t.client_id, 'tarefa.checklist_retirado', jsonb_build_object('item', c.texto), null);
end;
$$;
revoke all on function private.ops_checklist_arquivar_impl(uuid) from public, anon, authenticated;
grant execute on function private.ops_checklist_arquivar_impl(uuid) to authenticated;

-- 6) Nova ordem (lista completa dos itens ativos)
create or replace function private.ops_checklist_ordenar_impl(p_task uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare t public.ops_tasks; v_ativos uuid[];
begin
  t := private.ops_checklist_task(p_task, true);
  select coalesce(array_agg(id order by id), '{}') into v_ativos from public.ops_task_checklist where task_id = p_task and arquivado_em is null;
  if coalesce(cardinality(p_ids), 0) <> cardinality(v_ativos) or (select coalesce(array_agg(x order by x), '{}') from unnest(p_ids) x) <> v_ativos then
    raise exception 'A lista mudou enquanto você reordenava. Recarregue e tente de novo.' using errcode = '40001';
  end if;
  update public.ops_task_checklist c set posicao = o.ord from unnest(p_ids) with ordinality o(id, ord) where c.id = o.id;
end;
$$;
revoke all on function private.ops_checklist_ordenar_impl(uuid, uuid[]) from public, anon, authenticated;
grant execute on function private.ops_checklist_ordenar_impl(uuid, uuid[]) to authenticated;

-- Funções públicas finas
create or replace function public.ops_checklist_lista(p_task uuid)
returns table (id uuid, texto text, feito boolean, feito_em timestamptz, feito_por_nome text, posicao integer)
language sql stable security invoker set search_path = '' as $$ select * from private.ops_checklist_lista_impl(p_task) $$;
create or replace function public.ops_checklist_adicionar(p_task uuid, p_texto text)
returns uuid language sql security invoker set search_path = '' as $$ select private.ops_checklist_adicionar_impl(p_task, p_texto) $$;
create or replace function public.ops_checklist_marcar(p_item uuid, p_feito boolean)
returns void language sql security invoker set search_path = '' as $$ select private.ops_checklist_marcar_impl(p_item, p_feito) $$;
create or replace function public.ops_checklist_renomear(p_item uuid, p_texto text)
returns void language sql security invoker set search_path = '' as $$ select private.ops_checklist_renomear_impl(p_item, p_texto) $$;
create or replace function public.ops_checklist_arquivar(p_item uuid)
returns void language sql security invoker set search_path = '' as $$ select private.ops_checklist_arquivar_impl(p_item) $$;
create or replace function public.ops_checklist_ordenar(p_task uuid, p_ids uuid[])
returns void language sql security invoker set search_path = '' as $$ select private.ops_checklist_ordenar_impl(p_task, p_ids) $$;
revoke all on function public.ops_checklist_lista(uuid) from public, anon;
revoke all on function public.ops_checklist_adicionar(uuid, text) from public, anon;
revoke all on function public.ops_checklist_marcar(uuid, boolean) from public, anon;
revoke all on function public.ops_checklist_renomear(uuid, text) from public, anon;
revoke all on function public.ops_checklist_arquivar(uuid) from public, anon;
revoke all on function public.ops_checklist_ordenar(uuid, uuid[]) from public, anon;
grant execute on function public.ops_checklist_lista(uuid) to authenticated;
grant execute on function public.ops_checklist_adicionar(uuid, text) to authenticated;
grant execute on function public.ops_checklist_marcar(uuid, boolean) to authenticated;
grant execute on function public.ops_checklist_renomear(uuid, text) to authenticated;
grant execute on function public.ops_checklist_arquivar(uuid) to authenticated;
grant execute on function public.ops_checklist_ordenar(uuid, uuid[]) to authenticated;
