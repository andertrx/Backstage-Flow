-- Etapa 62.2 (05/12/2026) — Mudar UM campo de uma tarefa/subtarefa (título, prazo ou prioridade) direto na linha, estilo ClickUp.
-- Não cria regra nova: lê a tarefa como está, troca só o campo pedido e chama a gravação de sempre (private.ops_task_save_impl),
-- que confere permissão, versão, arquivada, setor e grava o histórico. Etiquetas, pessoas e tarefa principal não são enviadas,
-- então continuam como estão.

create or replace function private.ops_task_patch_impl(p_id uuid, p_version integer, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  t public.ops_tasks;
  k text;
begin
  if p is null or jsonb_typeof(p) <> 'object' or p = '{}'::jsonb then
    raise exception 'Nada para mudar.' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('title', 'due_date', 'priority') then
      raise exception 'Este campo não se muda por aqui: %', k using errcode = '22023';
    end if;
  end loop;
  if p ? 'priority' and coalesce(p ->> 'priority', '') not in ('baixa', 'media', 'alta', 'urgente') then
    raise exception 'Prioridade inválida.' using errcode = '22023';
  end if;
  if p ? 'title' and char_length(btrim(coalesce(p ->> 'title', ''))) < 3 then
    raise exception 'Escreva o título (mínimo 3 letras).' using errcode = '22023';
  end if;

  select * into t from public.ops_tasks where id = p_id;
  if t.id is null or t.deleted_at is not null or not private.ops_task_visible(p_id) then
    raise exception 'Tarefa não encontrada.' using errcode = '22023';
  end if;
  if p ? 'due_date' and nullif(p ->> 'due_date', '') is not null and t.start_date is not null and (p ->> 'due_date')::date < t.start_date then
    raise exception 'O prazo não pode ser antes do início.' using errcode = '22023';
  end if;

  return private.ops_task_save_impl(p_id, p_version, jsonb_build_object(
    'title', case when p ? 'title' then btrim(p ->> 'title') else t.title end,
    'description', coalesce(t.description, ''),
    'client_id', coalesce(t.client_id::text, ''),
    'sector_id', t.sector_id,
    'priority', case when p ? 'priority' then p ->> 'priority' else t.priority::text end,
    'start_date', coalesce(t.start_date::text, ''),
    'due_date', case when p ? 'due_date' then coalesce(p ->> 'due_date', '') else coalesce(t.due_date::text, '') end,
    'effort_hours', coalesce(t.effort_hours::text, ''),
    'visibility', t.visibility::text,
    'client_stage_id', coalesce(t.client_stage_id, ''),
    'mandatory', t.mandatory));
end;
$$;
revoke all on function private.ops_task_patch_impl(uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function private.ops_task_patch_impl(uuid, integer, jsonb) to authenticated;

create or replace function public.ops_task_patch(p_id uuid, p_version integer, p jsonb)
returns uuid language sql security invoker set search_path = '' as $$ select private.ops_task_patch_impl(p_id, p_version, p) $$;
revoke all on function public.ops_task_patch(uuid, integer, jsonb) from public, anon;
grant execute on function public.ops_task_patch(uuid, integer, jsonb) to authenticated;
