-- Teste da Etapa 62.4: checklist dentro da tarefa. Transação desfeita ("R: N verificações OK").
-- Cria uma tarefa de teste com o administrador e mexe na checklist dela; confere regras, histórico e que nada é apagado.
do $$
declare
  v_admin uuid; v_visu uuid; v_sector uuid; v_task uuid; a uuid; b uuid; c uuid; v_ok int := 0; n int;
begin
  select id into v_admin from public.profiles where role = 'admin' and active order by created_at limit 1;
  select p.id into v_visu from public.profiles p where p.role = 'visualizador' and p.active order by p.created_at limit 1;
  select id into v_sector from public.ops_sectors where status = 'ativo' order by created_at limit 1;
  if v_admin is null or v_sector is null then raise exception 'faltam dados para o teste (admin e um setor ativo)'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_task := public.ops_task_save(null, null, jsonb_build_object('title', 'Teste 62.4 checklist', 'description', '', 'client_id', '', 'sector_id', v_sector,
    'priority', 'media', 'start_date', '', 'due_date', '', 'effort_hours', '', 'visibility', 'setor', 'tags', '[]'::jsonb, 'client_stage_id', '', 'mandatory', false,
    'people', jsonb_build_object('principal', v_admin, 'adicionais', '[]'::jsonb, 'aprovadores', '[]'::jsonb, 'observadores', '[]'::jsonb)));

  -- 1. Incluir, listar na ordem, marcar e desmarcar
  a := public.ops_checklist_adicionar(v_task, '  Escrever a legenda ');
  b := public.ops_checklist_adicionar(v_task, 'Escolher a foto');
  c := public.ops_checklist_adicionar(v_task, 'Agendar');
  select count(*) into n from public.ops_checklist_lista(v_task);
  if n <> 3 or (select texto from public.ops_checklist_lista(v_task) limit 1) <> 'Escrever a legenda' then raise exception 'FALHA 1a: lista/ordem/espaços'; end if;
  perform public.ops_checklist_marcar(a, true);
  if not (select feito from public.ops_checklist_lista(v_task) where id = a) then raise exception 'FALHA 1b: não marcou'; end if;
  perform public.ops_checklist_marcar(a, false);
  if (select feito from public.ops_checklist_lista(v_task) where id = a) then raise exception 'FALHA 1c: não desmarcou'; end if;
  v_ok := v_ok + 1;

  -- 2. Renomear, reordenar, tirar (arquiva, não apaga)
  perform public.ops_checklist_renomear(b, 'Escolher a foto do produto');
  perform public.ops_checklist_ordenar(v_task, array[c, b, a]);
  if (select id from public.ops_checklist_lista(v_task) limit 1) <> c then raise exception 'FALHA 2a: não reordenou'; end if;
  begin perform public.ops_checklist_ordenar(v_task, array[c, b]); raise exception 'FALHA 2b: ordem incompleta aceita'; exception when sqlstate '40001' then null; end;
  perform public.ops_checklist_arquivar(c);
  select count(*) into n from public.ops_checklist_lista(v_task);
  if n <> 2 then raise exception 'FALHA 2c: item tirado ainda aparece'; end if;
  reset role;
  if (select arquivado_em from public.ops_task_checklist where id = c) is null then raise exception 'FALHA 2d: não ficou guardado como arquivado'; end if;
  v_ok := v_ok + 1;

  -- 3. Histórico registra cada ação
  select count(*) into n from public.ops_activity where task_id = v_task and action in
    ('tarefa.checklist_incluido', 'tarefa.checklist_feito', 'tarefa.checklist_reaberto', 'tarefa.checklist_renomeado', 'tarefa.checklist_retirado');
  if n < 7 then raise exception 'FALHA 3: histórico com % registros (esperava 7)', n; end if;
  v_ok := v_ok + 1;

  -- 4. Validações e acesso
  set local role authenticated;
  begin perform public.ops_checklist_adicionar(v_task, '   '); raise exception 'FALHA 4a: vazio aceito'; exception when sqlstate '22023' then null; end;
  begin perform public.ops_checklist_adicionar(v_task, repeat('x', 201)); raise exception 'FALHA 4b: grande aceito'; exception when sqlstate '22023' then null; end;
  begin perform 1 from public.ops_task_checklist; raise exception 'FALHA 4c: leu a tabela direto'; exception when insufficient_privilege then null; end;
  if v_visu is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_visu, 'role', 'authenticated')::text, true);
    begin perform public.ops_checklist_adicionar(v_task, 'Intruso'); raise exception 'FALHA 4d: visualizador incluiu';
    exception when others then if sqlerrm like 'FALHA%' then raise; end if; end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  end if;
  reset role;
  v_ok := v_ok + 1;

  -- 5. Tarefa arquivada: só leitura
  set local role authenticated;
  perform public.ops_task_archive(v_task, true);
  begin perform public.ops_checklist_marcar(a, true); raise exception 'FALHA 5: mexeu em tarefa arquivada'; exception when sqlstate '22023' then null; end;
  reset role;
  v_ok := v_ok + 1;

  raise exception 'R: % verificações OK', v_ok;
end $$;
