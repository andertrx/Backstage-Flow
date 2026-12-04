-- Teste da Etapa 59: aviso "Saldos acabando". Transação desfeita ("R: N verificações OK").
-- Precisa de: 1 admin e ao menos 1 conta de anúncio (gestor e visualizador são usados se existirem; sem gestor, o admin faz o papel, a regra é a mesma).
do $$
declare
  v_admin uuid; v_gestor uuid; v_visu uuid; v_conta uuid; v_ok int := 0; n int; c record;
begin
  select id into v_admin from public.profiles where role = 'admin' and active order by created_at limit 1;
  select id into v_gestor from public.profiles where role = 'gestor' and active order by created_at limit 1;
  select id into v_visu from public.profiles where role = 'visualizador' and active order by created_at limit 1;
  select id into v_conta from public.ad_accounts order by created_at limit 1;
  v_gestor := coalesce(v_gestor, v_admin);
  if v_admin is null or v_conta is null then raise exception 'faltam dados para o teste (admin e uma conta)'; end if;

  -- 1. Qualquer pessoa logada lê a configuração; padrão: ligado, 2 dias, 09:00 e 15:00
  perform set_config('request.jwt.claims', json_build_object('sub', coalesce(v_visu, v_admin), 'role', 'authenticated')::text, true);
  set local role authenticated;
  select * into c from public.saldo_aviso_config();
  if c.dias_antes is null or cardinality(c.horarios) < 1 then raise exception 'FALHA 1: configuração não lida'; end if;
  v_ok := v_ok + 1;

  -- 2. Visualizador não muda a configuração
  if v_visu is not null then
    begin perform public.saldo_aviso_salvar(true, 2, array['09:00']); raise exception 'FALHA 2: visualizador salvou';
    exception when insufficient_privilege then null; end;
  end if;
  v_ok := v_ok + 1;

  -- 3. Gestor muda: valida dias e horários; ordena e tira repetidos
  perform set_config('request.jwt.claims', json_build_object('sub', v_gestor, 'role', 'authenticated')::text, true);
  begin perform public.saldo_aviso_salvar(true, 0, array['09:00']); raise exception 'FALHA 3a: 0 dias aceito'; exception when sqlstate '22023' then null; end;
  begin perform public.saldo_aviso_salvar(true, 31, array['09:00']); raise exception 'FALHA 3b: 31 dias aceito'; exception when sqlstate '22023' then null; end;
  begin perform public.saldo_aviso_salvar(true, 2, array['25:00', 'abc']); raise exception 'FALHA 3c: horário inválido aceito'; exception when sqlstate '22023' then null; end;
  perform public.saldo_aviso_salvar(true, 3, array['15:00', '09:00', '09:00', '99:99']);
  select * into c from public.saldo_aviso_config();
  if c.dias_antes <> 3 or c.horarios <> array['09:00', '15:00'] or not c.ligado then raise exception 'FALHA 3d: valor salvo errado (%, %)', c.dias_antes, c.horarios; end if;
  v_ok := v_ok + 1;

  -- 4. Sem acesso direto às tabelas
  begin perform 1 from public.saldo_aviso_config; raise exception 'FALHA 4a: leu a tabela direto'; exception when insufficient_privilege then null; end;
  begin update public.saldo_aviso_config set dias_antes = 1; raise exception 'FALHA 4b: gravou direto'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.saldo_aviso_visto; raise exception 'FALHA 4c: leu o visto direto'; exception when insufficient_privilege then null; end;
  v_ok := v_ok + 1;

  -- 5. "Já vi": cada pessoa tem o seu
  perform public.saldo_aviso_visto_marcar(array[v_conta]);
  select count(*) into n from public.saldo_aviso_visto_lista() where ad_account_id = v_conta;
  if n <> 1 then raise exception 'FALHA 5a: não registrou o visto'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', coalesce(v_visu, v_admin), 'role', 'authenticated')::text, true);
  if v_visu is not null then
    select count(*) into n from public.saldo_aviso_visto_lista() where ad_account_id = v_conta;
    if n <> 0 then raise exception 'FALHA 5b: viu o visto de outra pessoa'; end if;
  end if;
  v_ok := v_ok + 1;

  -- 6. Auditoria da mudança
  reset role;
  if not exists (select 1 from public.audit_logs where action = 'saldo_aviso.salvar' and actor_id = v_gestor) then raise exception 'FALHA 6: sem auditoria'; end if;
  v_ok := v_ok + 1;

  raise exception 'R: % verificações OK', v_ok;
end $$;
