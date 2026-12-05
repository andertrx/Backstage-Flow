-- Teste da Etapa 62.2: mudar UM campo da tarefa/subtarefa (ops_task_patch). Transação desfeita ("R: N verificações OK").
-- Cria uma tarefa de teste com o administrador (como responsável), muda campo a campo e confere que o resto não muda.
do $$
declare
  v_admin uuid; v_sector uuid; v_id uuid; v_ver int; v_ok int := 0; t record; n int;
begin
  select id into v_admin from public.profiles where role = 'admin' and active order by created_at limit 1;
  select id into v_sector from public.ops_sectors where status = 'ativo' order by created_at limit 1;
  if v_admin is null or v_sector is null then raise exception 'faltam dados para o teste (admin e um setor ativo)'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_id := public.ops_task_save(null, null, jsonb_build_object('title', 'Teste 62 mudar um campo', 'description', 'Descrição que não pode sumir', 'client_id', '',
    'sector_id', v_sector, 'priority', 'media', 'start_date', '2030-01-10', 'due_date', '', 'effort_hours', '2', 'visibility', 'setor',
    'tags', jsonb_build_array('etiqueta-teste'), 'client_stage_id', '', 'mandatory', false,
    'people', jsonb_build_object('principal', v_admin, 'adicionais', '[]'::jsonb, 'aprovadores', '[]'::jsonb, 'observadores', '[]'::jsonb)));
  reset role;
  select version into v_ver from public.ops_tasks where id = v_id;

  -- 1. Prioridade muda; descrição, esforço, início e etiqueta continuam
  set local role authenticated;
  perform public.ops_task_patch(v_id, v_ver, '{"priority":"urgente"}');
  reset role;
  select * into t from public.ops_tasks where id = v_id;
  if t.priority::text <> 'urgente' or t.description <> 'Descrição que não pode sumir' or t.effort_hours <> 2 or t.start_date <> '2030-01-10'::date then
    raise exception 'FALHA 1a: mudou mais que a prioridade';
  end if;
  if not exists (select 1 from public.ops_task_tags tt join public.ops_tags g on g.id = tt.tag_id where tt.task_id = v_id and g.name = 'etiqueta-teste') then
    raise exception 'FALHA 1b: a etiqueta sumiu';
  end if;
  if t.version <> v_ver + 1 then raise exception 'FALHA 1c: versão não subiu'; end if;
  v_ver := t.version;
  v_ok := v_ok + 1;

  -- 2. Prazo e título mudam; histórico registra
  set local role authenticated;
  perform public.ops_task_patch(v_id, v_ver, '{"due_date":"2030-02-01"}');
  v_ver := v_ver + 1;
  perform public.ops_task_patch(v_id, v_ver, '{"title":"Teste 62 renomeado"}');
  v_ver := v_ver + 1;
  reset role;
  select * into t from public.ops_tasks where id = v_id;
  if t.due_date <> '2030-02-01'::date or t.title <> 'Teste 62 renomeado' then raise exception 'FALHA 2a: prazo/título não mudaram'; end if;
  select count(*) into n from public.ops_activity where task_id = v_id and action = 'tarefa.editada';
  if n < 3 then raise exception 'FALHA 2b: histórico com % edições (esperava 3)', n; end if;
  v_ok := v_ok + 1;

  -- 3. Recusas: campo não permitido, prioridade inválida, título curto, prazo antes do início, versão velha
  set local role authenticated;
  begin perform public.ops_task_patch(v_id, v_ver, '{"description":"x"}'); raise exception 'FALHA 3a'; exception when sqlstate '22023' then null; end;
  begin perform public.ops_task_patch(v_id, v_ver, '{"priority":"maxima"}'); raise exception 'FALHA 3b'; exception when sqlstate '22023' then null; end;
  begin perform public.ops_task_patch(v_id, v_ver, '{"title":"ab"}'); raise exception 'FALHA 3c'; exception when sqlstate '22023' then null; end;
  begin perform public.ops_task_patch(v_id, v_ver, '{"due_date":"2030-01-01"}'); raise exception 'FALHA 3d'; exception when sqlstate '22023' then null; end;
  begin perform public.ops_task_patch(v_id, v_ver - 1, '{"priority":"baixa"}'); raise exception 'FALHA 3e: versão velha aceita'; exception when sqlstate '40001' then null; end;
  begin perform public.ops_task_patch(v_id, v_ver, '{}'); raise exception 'FALHA 3f'; exception when sqlstate '22023' then null; end;
  reset role;
  v_ok := v_ok + 1;

  -- 4. Sem login não muda nada
  perform set_config('request.jwt.claims', '', true);
  set local role authenticated;
  begin perform public.ops_task_patch(v_id, v_ver, '{"priority":"baixa"}'); raise exception 'FALHA 4: sem login mudou';
  exception when others then if sqlerrm like 'FALHA%' then raise; end if; end;
  reset role;
  v_ok := v_ok + 1;

  raise exception 'R: % verificações OK', v_ok;
end $$;
