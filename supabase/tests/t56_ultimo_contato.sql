-- Teste da Etapa 56: último contato pelos grupos. Transação desfeita ("R: N verificações OK").
-- Precisa de: 1 admin, 1 gestor e 1 visualizador ativos, e ao menos 1 grupo ligado a cliente ativo com um disparo (wa_disparos) já feito.
do $$
declare
  v_admin uuid; v_gestor uuid; v_visu uuid; v_cli uuid; v_grupo text; v_disp bigint; v_ok int := 0; r text; t record; v_id uuid; n int;
begin
  select id into v_admin from public.profiles where role = 'admin' and active order by created_at limit 1;
  select id into v_gestor from public.profiles where role = 'gestor' and active order by created_at limit 1;
  select id into v_visu from public.profiles where role = 'visualizador' and active order by created_at limit 1;
  select d.id, d.grupo_id, d.cliente_id into v_disp, v_grupo, v_cli from public.wa_disparos d
    join public.wa_grupos w on w.grupo_id = d.grupo_id and w.cliente_id = d.cliente_id and w.desvinculado_em is null
    join public.clients c on c.id = d.cliente_id and c.status = 'ativo'
   order by d.id desc limit 1;
  delete from public.wa_grupo_contato where grupo_id = v_grupo;

  -- 1. Mensagem do cliente, sua e do time: cada lado guarda a última data
  insert into public.wa_equipe_numeros (nome, cauda) values ('Teste time', '91112222');
  r := public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_grupo, 'at', now() - interval '3 days', 'from_me', false, 'cauda', '00001111'));
  if r <> 'cliente' then raise exception 'FALHA 1a: %', r; end if;
  r := public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_grupo, 'at', now() - interval '2 days', 'from_me', false, 'cauda', '91112222'));
  if r <> 'time' then raise exception 'FALHA 1b: %', r; end if;
  r := public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_grupo, 'at', now() - interval '1 day', 'from_me', true));
  if r <> 'voce' then raise exception 'FALHA 1c: %', r; end if;
  -- mais antiga não apaga a mais nova
  perform public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_grupo, 'at', now() - interval '10 days', 'from_me', true));
  select * into t from public.wa_grupo_contato where cliente_id = v_cli and grupo_id = v_grupo;
  if t.ultima_voce_em::date <> (now() - interval '1 day')::date or t.ultima_time_em is null or t.ultima_cliente_em is null then raise exception 'FALHA 1d: %', t; end if;
  v_ok := v_ok + 1;

  -- 2. Grupo que não está ligado a cliente: nada é gravado
  r := public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', '120363000000000000@g.us', 'at', now(), 'from_me', false));
  if r <> 'grupo_fora' or exists (select 1 from public.wa_grupo_contato where grupo_id = '120363000000000000@g.us') then raise exception 'FALHA 2: %', r; end if;
  v_ok := v_ok + 1;

  -- 3. Relatório automático (disparo saindo agora): mensagem nossa não conta; a do cliente no mesmo minuto conta
  update public.wa_disparos set status = 'enviado', enviado_em = now() where id = v_disp;
  r := public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_grupo, 'at', now(), 'from_me', true));
  if r <> 'automatico' then raise exception 'FALHA 3a: %', r; end if;
  if (select ultima_voce_em from public.wa_grupo_contato where cliente_id = v_cli and grupo_id = v_grupo)::date <> (now() - interval '1 day')::date then raise exception 'FALHA 3b: relatório contou'; end if;
  r := public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_grupo, 'at', now(), 'from_me', false));
  if r <> 'cliente' then raise exception 'FALHA 3c: %', r; end if;
  v_ok := v_ok + 1;

  -- 4. Datas inválidas ou fora do prazo e grupo inválido
  if public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_grupo, 'at', now() + interval '1 hour', 'from_me', true)) <> 'fora_do_prazo'
     or public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_grupo, 'at', now() - interval '90 days', 'from_me', true)) <> 'fora_do_prazo'
     or public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', 'nao-e-grupo', 'at', now(), 'from_me', true)) <> 'invalido' then
    raise exception 'FALHA 4';
  end if;
  v_ok := v_ok + 1;

  -- 5. Lista: o admin vê o cliente; o visualizador que não é AM não vê nada
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.grupo_contato_lista() x where x.cliente_id = v_cli and x.ultima_cliente_em is not null;
  if n <> 1 then raise exception 'FALHA 5a: admin não vê'; end if;
  if v_visu is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_visu, 'role', 'authenticated')::text, true);
    if exists (select 1 from public.grupo_contato_lista() x where not exists (select 1 from public.ops_client_ops o where o.client_id = x.cliente_id and o.am_user_id = v_visu)) then
      raise exception 'FALHA 5b: visualizador vê cliente que não é dele';
    end if;
    if exists (select 1 from public.wa_equipe_numeros) then raise exception 'FALHA 5c: visualizador vê números da equipe'; end if;
  end if;
  v_ok := v_ok + 1;

  -- 6. Números da equipe: só o admin cadastra; guarda só os 8 últimos dígitos; repetido recusa; arquiva
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  v_id := public.wa_equipe_numero_salvar('Fulano', '+55 (67) 9 9333-4444');
  reset role;
  if (select cauda from public.wa_equipe_numeros where id = v_id) <> '93334444' then raise exception 'FALHA 6a'; end if;
  set local role authenticated;
  begin perform public.wa_equipe_numero_salvar('Outro', '67 99333-4444'); raise exception 'FALHA 6b: repetido'; exception when sqlstate '23505' then null; end;
  begin perform public.wa_equipe_numero_salvar('Curto', '1234'); raise exception 'FALHA 6c: curto'; exception when sqlstate '22023' then null; end;
  if v_gestor is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', v_gestor, 'role', 'authenticated')::text, true);
    begin perform public.wa_equipe_numero_salvar('X', '67999998888'); raise exception 'FALHA 6d: gestor cadastrou'; exception when insufficient_privilege then null; end;
    perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  end if;
  perform public.wa_equipe_numero_arquivar(v_id);
  reset role;
  if (select arquivado_em from public.wa_equipe_numeros where id = v_id) is null then raise exception 'FALHA 6e: não arquivou'; end if;
  v_ok := v_ok + 1;

  -- 7. Ninguém da tela registra mensagens nem lê a chave
  set local role authenticated;
  begin perform public.wa_grupo_contato_registrar('{}'); raise exception 'FALHA 7a'; exception when insufficient_privilege then null; end;
  begin perform public.wa_grupo_contato_chave(); raise exception 'FALHA 7b'; exception when insufficient_privilege then null; end;
  v_ok := v_ok + 1;

  raise exception 'R: % verificações OK (desfeito)', v_ok;
end $$;
