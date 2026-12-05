-- Teste da Etapa 63.1: contrato do cliente com a agência (só administrador). Transação desfeita ("R: N verificações OK").
-- Precisa de: 1 admin ativo, 1 visualizador ativo e 1 cliente ativo.
do $$
declare
  v_admin uuid; v_visu uuid; v_cli uuid; v_id1 uuid; v_id2 uuid; v_ok int := 0; n int; v_sit text;
begin
  select id into v_admin from public.profiles where role = 'admin' and active order by created_at limit 1;
  select id into v_visu from public.profiles where role = 'visualizador' and active order by created_at limit 1;
  select id into v_cli from public.clients where status = 'ativo' and excluded_at is null order by created_at limit 1;
  if v_admin is null or v_visu is null or v_cli is null then raise exception 'faltam dados para o teste (admin, visualizador e um cliente)'; end if;

  -- 1. Administrador cadastra; a lista traz o vigente; a auditoria registra "contrato.criar"
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_id1 := public.contrato_salvar(v_cli, jsonb_build_object('fee_mensal', 3500, 'moeda', 'BRL', 'dia_vencimento', 10, 'inicio', '2026-11-01', 'reajuste_obs', 'IPCA anual'));
  select count(*) into n from public.contrato_lista(v_cli) where id = v_id1 and situacao = 'ativo' and fee_mensal = 3500 and dia_vencimento = 10;
  if n <> 1 then raise exception 'FALHA 1a: contrato não aparece como vigente'; end if;
  reset role;
  if not exists (select 1 from public.audit_logs where target_id = v_id1::text and action = 'contrato.criar') then raise exception 'FALHA 1b: sem auditoria'; end if;
  v_ok := v_ok + 1;

  -- 2. Trocar: o antigo vira "substituido" (não é apagado) e aponta para o novo; o pausado continua pausado
  set local role authenticated;
  perform public.contrato_pausar(v_id1, true);
  v_id2 := public.contrato_salvar(v_cli, jsonb_build_object('fee_mensal', '4200.50', 'moeda', 'BRL', 'dia_vencimento', 5, 'inicio', '2026-12-01'));
  reset role;
  select situacao into v_sit from public.cliente_contratos where id = v_id1;
  if v_sit <> 'substituido' or (select substituido_por from public.cliente_contratos where id = v_id1) <> v_id2 then raise exception 'FALHA 2a: antigo não virou substituído'; end if;
  if (select situacao from public.cliente_contratos where id = v_id2) <> 'pausado' then raise exception 'FALHA 2b: troca perdeu o "pausado"'; end if;
  if (select count(*) from public.cliente_contratos where cliente_id = v_cli and situacao in ('ativo', 'pausado')) <> 1 then raise exception 'FALHA 2c: mais de um vigente'; end if;
  if not exists (select 1 from public.audit_logs where target_id = v_id2::text and action = 'contrato.trocar' and (details ->> 'fee_anterior')::numeric = 3500) then
    raise exception 'FALHA 2d: auditoria da troca';
  end if;
  v_ok := v_ok + 1;

  -- 3. Validações: valor, dia, datas, moeda, encerrar sem motivo ou antes do início
  set local role authenticated;
  perform public.contrato_pausar(v_id2, false);
  begin perform public.contrato_salvar(v_cli, jsonb_build_object('fee_mensal', 0, 'dia_vencimento', 10, 'inicio', '2026-11-01')); raise exception 'FALHA 3a: valor zero aceito'; exception when sqlstate '22023' then null; end;
  begin perform public.contrato_salvar(v_cli, jsonb_build_object('fee_mensal', 100, 'dia_vencimento', 31, 'inicio', '2026-11-01')); raise exception 'FALHA 3b: dia 31 aceito'; exception when sqlstate '22023' then null; end;
  begin perform public.contrato_salvar(v_cli, jsonb_build_object('fee_mensal', 100, 'dia_vencimento', 10, 'inicio', '2026-11-01', 'fim', '2026-10-01')); raise exception 'FALHA 3c: fim antes do início'; exception when sqlstate '22023' then null; end;
  begin perform public.contrato_salvar(v_cli, jsonb_build_object('fee_mensal', 100, 'moeda', 'EUR', 'dia_vencimento', 10, 'inicio', '2026-11-01')); raise exception 'FALHA 3d: EUR aceito'; exception when sqlstate '22023' then null; end;
  begin perform public.contrato_salvar(v_cli, jsonb_build_object('fee_mensal', 'abc', 'dia_vencimento', 10, 'inicio', '2026-11-01')); raise exception 'FALHA 3e: texto aceito'; exception when sqlstate '22023' then null; end;
  begin perform public.contrato_encerrar(v_id2, '2026-12-20', 'inventado', null); raise exception 'FALHA 3f: motivo inválido aceito'; exception when sqlstate '22023' then null; end;
  begin perform public.contrato_encerrar(v_id2, '2026-11-15', 'preco', null); raise exception 'FALHA 3g: encerrar antes do início'; exception when sqlstate '22023' then null; end;
  v_ok := v_ok + 1;

  -- 4. Encerrar: guarda data e motivo; a lista mostra o nome do motivo; nada é apagado
  perform public.contrato_encerrar(v_id2, '2026-12-20', 'outra_agencia', 'ficou com agência local');
  select count(*) into n from public.contrato_lista(v_cli) where id = v_id2 and situacao = 'encerrado' and motivo_saida = 'Foi para outra agência' and encerrado_em = '2026-12-20';
  if n <> 1 then raise exception 'FALHA 4a: encerramento não aparece'; end if;
  if (select count(*) from public.contrato_lista(v_cli)) <> 2 then raise exception 'FALHA 4b: histórico perdeu versões'; end if;
  begin perform public.contrato_pausar(v_id2, true); raise exception 'FALHA 4c: pausou contrato encerrado'; exception when sqlstate 'P0002' then null; end;
  v_ok := v_ok + 1;

  -- 5. Quem não é administrador: recusado em tudo, e não lê a tabela direto
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_visu, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform * from public.contrato_lista(v_cli); raise exception 'FALHA 5a: visualizador leu'; exception when sqlstate '42501' then null; end;
  begin perform * from public.contrato_motivos(); raise exception 'FALHA 5b: visualizador leu motivos'; exception when sqlstate '42501' then null; end;
  begin perform public.contrato_salvar(v_cli, jsonb_build_object('fee_mensal', 100, 'dia_vencimento', 10, 'inicio', '2026-11-01')); raise exception 'FALHA 5c: visualizador salvou'; exception when sqlstate '42501' then null; end;
  begin perform 1 from public.cliente_contratos limit 1; raise exception 'FALHA 5d: leu a tabela direto'; exception when insufficient_privilege then null; end;
  reset role;
  v_ok := v_ok + 1;

  raise exception 'R: % verificações OK', v_ok;
end;
$$;
