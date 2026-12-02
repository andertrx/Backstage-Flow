-- Teste da T5.47: marcar a venda (em qualquer tela) tira a pessoa da lista de Vendas sugeridas. Transação desfeita.
-- Precisa de: 1 admin ativo e 1 contato ativo com site e conversa (wa_hash ou ph_hash) de cliente ativo com etapa "ganha" e etapa "Qualificado" com evento.
do $$
declare
  v_admin uuid; v_ct bigint; v_cli uuid; v_stage uuid; v_qual uuid; v_hash text; v_conn uuid; v_s1 uuid; v_s2 uuid; v_ok int := 0;
begin
  select id into v_admin from public.profiles where role = 'admin' and active order by created_at limit 1;
  select k.id, k.client_id, coalesce(k.ph_hash, k.wa_hash) into v_ct, v_cli, v_hash from public.tracking_contacts k
   where k.archived_at is null and k.container_id is not null and coalesce(k.ph_hash, k.wa_hash) is not null and private.client_is_active(k.client_id)
     and exists (select 1 from public.tracking_contact_stages s where s.client_id = k.client_id and s.kind = 'ganha' and s.archived_at is null)
   order by k.id limit 1;
  select id into v_stage from public.tracking_contact_stages where client_id = v_cli and kind = 'ganha' and archived_at is null order by position limit 1;
  select id into v_conn from public.tracking_whatsapp_connections where client_id = v_cli limit 1;
  if v_conn is null then
    select id into v_conn from public.tracking_whatsapp_connections limit 1;
  end if;
  -- duas sugestões pendentes: uma ligada ao contato por contact_id, outra só pelo código da conversa; e uma de OUTRA pessoa
  insert into public.tracking_wa_suggestions (client_id, connection_id, contact_id, wa_hash, push_name, phone_tail, day, reason, confidence)
  values (v_cli, v_conn, v_ct, repeat('d', 64), 'Teste A', '0001', current_date - 5, 'teste', 'alta') returning id into v_s1;
  insert into public.tracking_wa_suggestions (client_id, connection_id, contact_id, wa_hash, push_name, phone_tail, day, reason, confidence)
  values (v_cli, v_conn, null, v_hash, 'Teste B', '0002', current_date - 6, 'teste', 'alta') returning id into v_s2;
  insert into public.tracking_wa_suggestions (client_id, connection_id, contact_id, wa_hash, push_name, phone_tail, day, reason, confidence)
  values (v_cli, v_conn, null, repeat('e', 64), 'Teste C (outra pessoa)', '0003', current_date - 7, 'teste', 'alta');

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 1. Marcar a venda pela função de contatos (como em Contatos/Conversa): as duas sugestões desta pessoa viram confirmadas
  perform public.contact_update(v_ct, v_stage, null, 10, 'BRL', 'T547-A');
  reset role;
  if (select status from public.tracking_wa_suggestions where id = v_s1) <> 'confirmada' then raise exception 'FALHA 1a: sugestão ligada pelo contato continuou pendente'; end if;
  if (select status from public.tracking_wa_suggestions where id = v_s2) <> 'confirmada' then raise exception 'FALHA 1b: sugestão ligada pelo código da conversa continuou pendente'; end if;
  if (select expires_at from public.tracking_wa_suggestions where id = v_s1) is null then raise exception 'FALHA 1c: confirmada deve ter prazo de 30 dias'; end if;
  v_ok := v_ok + 1;

  -- 2. A sugestão de outra pessoa NÃO é mexida
  if (select status from public.tracking_wa_suggestions where client_id = v_cli and push_name = 'Teste C (outra pessoa)') <> 'pendente' then raise exception 'FALHA 2: mexeu na sugestão de outra pessoa'; end if;
  v_ok := v_ok + 1;

  -- 3. Só qualificar (sem venda) NÃO tira a sugestão
  update public.tracking_wa_suggestions set status = 'pendente', decided_at = null, expires_at = null, decided_by = null where id = v_s1;
  select id into v_qual from public.tracking_contact_stages where client_id = v_cli and kind = 'aberta' and archived_at is null and name ilike 'qualificad%' limit 1;
  if v_qual is not null then
    set local role authenticated;
    perform public.contact_update(v_ct, v_qual, null, null, null, null);
    reset role;
    if (select status from public.tracking_wa_suggestions where id = v_s1) <> 'pendente' then raise exception 'FALHA 3: só qualificar tirou a sugestão'; end if;
  end if;
  v_ok := v_ok + 1;

  -- 4. Venda sem valor também tira
  set local role authenticated;
  perform public.contact_update(v_ct, v_stage, null, null, 'BRL', 'T547-B', true);
  reset role;
  if (select status from public.tracking_wa_suggestions where id = v_s1) <> 'confirmada' then raise exception 'FALHA 4: venda sem valor não tirou a sugestão'; end if;
  v_ok := v_ok + 1;

  raise exception 'R: % verificações OK (desfeito)', v_ok;
end $$;
