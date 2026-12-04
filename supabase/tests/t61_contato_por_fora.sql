-- Teste da Etapa 61: contato por fora do WhatsApp registrado à mão. Transação desfeita ("R: N verificações OK").
-- Precisa de: 1 admin ativo, 1 visualizador ativo (que não seja AM do cliente) e 1 cliente ativo com grupo ligado.
do $$
declare
  v_admin uuid; v_visu uuid; v_cli uuid; v_id uuid; v_ok int := 0; n int; v_x timestamptz;
begin
  select id into v_admin from public.profiles where role = 'admin' and active order by created_at limit 1;
  select p.id into v_visu from public.profiles p where p.role = 'visualizador' and p.active
     and not exists (select 1 from public.ops_client_ops o where o.am_user_id = p.id) order by p.created_at limit 1;
  select c.id into v_cli from public.clients c join public.wa_grupos w on w.cliente_id = c.id and w.desvinculado_em is null
   where c.status = 'ativo' order by c.created_at limit 1;
  if v_admin is null or v_cli is null then raise exception 'faltam dados para o teste (admin e um cliente com grupo)'; end if;

  -- 1. Administrador registra; a lista traz data e tipo; só os dados guardados, observação fora da auditoria
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_id := public.contato_externo_salvar(v_cli, 'ligacao', now() - interval '1 hour', 'combinou novo orçamento');
  select count(*) into n from public.grupo_contato_lista() x where x.cliente_id = v_cli and x.ultima_externo_tipo = 'ligacao' and x.ultima_externo_em is not null;
  if n < 1 then raise exception 'FALHA 1a: lista sem o contato por fora'; end if;
  select count(*) into n from public.contato_externo_lista(v_cli) where tipo = 'ligacao' and observacao = 'combinou novo orçamento';
  if n <> 1 then raise exception 'FALHA 1b: contato não aparece na lista do cliente'; end if;
  reset role;
  if exists (select 1 from public.audit_logs where target_id = v_id::text and details::text like '%orçamento%') then raise exception 'FALHA 1c: observação foi para a auditoria'; end if;
  v_ok := v_ok + 1;

  -- 2. Validações: tipo, futuro, mais de 90 dias, observação grande
  set local role authenticated;
  begin perform public.contato_externo_salvar(v_cli, 'whatsapp', now(), null); raise exception 'FALHA 2a: tipo inválido aceito'; exception when sqlstate '22023' then null; end;
  begin perform public.contato_externo_salvar(v_cli, 'ligacao', now() + interval '2 days', null); raise exception 'FALHA 2b: futuro aceito'; exception when sqlstate '22023' then null; end;
  begin perform public.contato_externo_salvar(v_cli, 'ligacao', now() - interval '91 days', null); raise exception 'FALHA 2c: 91 dias aceito'; exception when sqlstate '22023' then null; end;
  begin perform public.contato_externo_salvar(v_cli, 'ligacao', now(), repeat('x', 201)); raise exception 'FALHA 2d: observação grande aceita'; exception when sqlstate '22023' then null; end;
  reset role;
  v_ok := v_ok + 1;

  -- 3. Quem não pode ver o cliente não registra, não lê e não mexe
  if v_visu is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_visu, 'role', 'authenticated')::text, true);
    set local role authenticated;
    begin perform public.contato_externo_salvar(v_cli, 'ligacao', now(), null); raise exception 'FALHA 3a: visualizador registrou'; exception when insufficient_privilege then null; end;
    select count(*) into n from public.contato_externo_lista(v_cli);
    if n <> 0 then raise exception 'FALHA 3b: visualizador leu os contatos'; end if;
    begin perform public.contato_externo_arquivar(v_id); raise exception 'FALHA 3c: visualizador arquivou'; exception when insufficient_privilege then null; end;
    begin perform 1 from public.cliente_contatos_externos; raise exception 'FALHA 3d: leu a tabela direto'; exception when insufficient_privilege then null; end;
    reset role;
  end if;
  v_ok := v_ok + 1;

  -- 4. Arquivar ("desfazer"): continua na tabela (histórico), mas some da lista e deixa de contar
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.contato_externo_arquivar(v_id);
  select count(*) into n from public.contato_externo_lista(v_cli);
  if n <> 0 then raise exception 'FALHA 4a: arquivado ainda aparece'; end if;
  reset role;
  if (select arquivado_em from public.cliente_contatos_externos where id = v_id) is null then raise exception 'FALHA 4b: não arquivou'; end if;
  v_ok := v_ok + 1;

  -- 5. Aviso de cliente vermelho considera o contato por fora (agendador roda sem ninguém logado)
  perform set_config('request.jwt.claims', '', true);
  update public.wa_grupo_contato set ultima_voce_em = null, ultima_time_em = null, ultima_cliente_em = null, ultima_manual_em = null,
         ultima_crm_em = now() - interval '8 days' where cliente_id = v_cli;
  delete from public.ops_notifications where dedupe_key like 'contato.vermelho.' || v_cli || '.%';
  perform private.contato_vermelho_avisar();
  select count(*) into n from public.ops_notifications where dedupe_key like 'contato.vermelho.' || v_cli || '.%';
  if n < 1 then raise exception 'FALHA 5a: deveria avisar (8 dias sem contato)'; end if;
  insert into public.cliente_contatos_externos (cliente_id, tipo, ocorreu_em, criado_por) values (v_cli, 'reuniao', now() - interval '1 day', v_admin);
  delete from public.ops_notifications where dedupe_key like 'contato.vermelho.' || v_cli || '.%';
  perform private.contato_vermelho_avisar();
  select count(*) into n from public.ops_notifications where dedupe_key like 'contato.vermelho.' || v_cli || '.%';
  if n <> 0 then raise exception 'FALHA 5b: reunião de ontem deveria deixar o cliente em dia'; end if;
  v_ok := v_ok + 1;

  raise exception 'R: % verificações OK', v_ok;
end $$;
