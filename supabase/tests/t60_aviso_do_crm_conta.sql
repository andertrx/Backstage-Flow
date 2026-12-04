-- Teste da Etapa 60: o aviso/relatório do CRM no grupo do cliente conta como contato ("aviso do CRM"). Transação desfeita ("R: N verificações OK").
-- Precisa de: 1 admin ativo e ao menos 1 envio do CRM (wa_disparos "enviado") para um grupo ligado a cliente ativo.
do $$
declare
  v_admin uuid; v_cli uuid; v_grupo text; v_em timestamptz; v_ok int := 0; r text; n int; t record;
begin
  select id into v_admin from public.profiles where role = 'admin' and active order by created_at limit 1;
  select d.cliente_id, d.grupo_id, coalesce(d.enviado_em, d.atualizado_em) into v_cli, v_grupo, v_em
    from public.wa_disparos d
    join public.wa_grupos w on w.grupo_id = d.grupo_id and w.cliente_id = d.cliente_id and w.desvinculado_em is null
    join public.clients c on c.id = d.cliente_id and c.status = 'ativo'
   where d.status = 'enviado' and coalesce(d.enviado_em, d.atualizado_em) > now() - interval '50 days'
   order by coalesce(d.enviado_em, d.atualizado_em) desc limit 1;
  if v_admin is null or v_cli is null then raise exception 'faltam dados para o teste (admin e um envio do CRM)'; end if;

  -- 1. Mensagem nossa junto com um envio do CRM vira "crm" (e não "voce")
  r := public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_grupo, 'at', v_em, 'from_me', true));
  if r <> 'crm' then raise exception 'FALHA 1a: esperava crm, veio %', r; end if;
  select * into t from public.wa_grupo_contato where cliente_id = v_cli and grupo_id = v_grupo;
  if t.ultima_crm_em is null or t.ultima_crm_em < v_em - interval '1 second' then raise exception 'FALHA 1b: data do aviso do CRM não guardada'; end if;
  v_ok := v_ok + 1;

  -- 2. Mensagem nossa longe de qualquer envio continua sendo "voce"
  r := public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_grupo, 'at', now() - interval '5 minutes', 'from_me', true));
  if r <> 'voce' then raise exception 'FALHA 2: esperava voce, veio %', r; end if;
  v_ok := v_ok + 1;

  -- 3. A lista traz a data do aviso do CRM
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.grupo_contato_lista() x where x.cliente_id = v_cli and x.ultima_crm_em is not null;
  if n < 1 then raise exception 'FALHA 3: lista sem a data do aviso do CRM'; end if;
  reset role;
  v_ok := v_ok + 1;

  -- (o aviso nunca notifica a própria pessoa logada; o agendador real roda sem ninguém logado)
  perform set_config('request.jwt.claims', '', true);

  -- 4. Aviso de cliente vermelho considera o aviso do CRM: só ele, há 7 dias → avisa; hoje → não avisa
  update public.wa_grupo_contato set ultima_voce_em = null, ultima_time_em = null, ultima_cliente_em = null, ultima_manual_em = null,
         ultima_crm_em = now() - interval '7 days' where cliente_id = v_cli;
  delete from public.ops_notifications where dedupe_key like 'contato.vermelho.' || v_cli || '.%';
  perform private.contato_vermelho_avisar();
  select count(*) into n from public.ops_notifications where dedupe_key like 'contato.vermelho.' || v_cli || '.%';
  if n < 1 then raise exception 'FALHA 4a: cliente só com aviso do CRM antigo não avisou'; end if;
  update public.wa_grupo_contato set ultima_crm_em = now() where cliente_id = v_cli;
  delete from public.ops_notifications where dedupe_key like 'contato.vermelho.' || v_cli || '.%';
  perform private.contato_vermelho_avisar();
  select count(*) into n from public.ops_notifications where dedupe_key like 'contato.vermelho.' || v_cli || '.%';
  if n <> 0 then raise exception 'FALHA 4b: aviso recente do CRM deveria deixar o cliente em dia'; end if;
  v_ok := v_ok + 1;

  raise exception 'R: % verificações OK', v_ok;
end $$;
