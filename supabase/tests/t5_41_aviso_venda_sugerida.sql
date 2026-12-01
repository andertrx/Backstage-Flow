-- T5.41 (01/12/2026): aviso de possível venda da IA. Roda numa transação desfeita (nada fica gravado).
begin;
do $$
declare v_conn uuid; v_client uuid; v_sug int; v_notif int; v_fila int; v_err int;
begin
  select w.id, w.client_id into v_conn, v_client from public.tracking_whatsapp_connections w where w.excluded_at is null limit 1;
  if v_conn is null then raise notice 'PULADO: nenhuma conexão de WhatsApp'; return; end if;
  update public.wa_avisos_config set tipos = array_append(tipos, 'n:whatsapp.sugestao') where not ('n:whatsapp.sugestao' = any (tipos));
  perform public.wa_suggestion_add(jsonb_build_object('connection_id', v_conn, 'wa_hash', repeat('a', 64), 'reason', 'teste', 'confidence', 'alta', 'day', '2099-01-01'));
  perform public.wa_suggestion_add(jsonb_build_object('connection_id', v_conn, 'wa_hash', repeat('b', 64), 'reason', 'teste 2', 'confidence', 'alta', 'day', '2099-01-01'));
  select count(*) into v_sug from public.tracking_wa_suggestions where client_id = v_client and day = '2099-01-01';
  if v_sug <> 2 then raise exception 'FALHOU: as 2 sugestões deviam ser gravadas (%), mesmo com o aviso', v_sug; end if;
  raise notice 'OK - sugestões gravadas';
  select count(*) into v_notif from public.ops_notifications n join public.profiles p on p.id = n.user_id
   where n.kind = 'whatsapp.sugestao' and n.dedupe_key = 'wa.sugestao.' || v_client || '.2099-01-01' and p.role = 'admin';
  if v_notif <> (select count(*) from public.profiles where active and role = 'admin' and private.ops_member_ok(id)) then
    raise exception 'FALHOU: um aviso por administrador por cliente por dia (veio %)', v_notif;
  end if;
  raise notice 'OK - um aviso por pessoa (2 sugestões no mesmo dia = 1 aviso)';
  if exists (select 1 from public.ops_notifications where kind = 'whatsapp.sugestao' and (title ~ '[0-9]{8}' or body ~ '[0-9]{8}')) then
    raise exception 'FALHOU: o aviso não pode ter telefone';
  end if;
  raise notice 'OK - aviso sem telefone';
  perform private.wa_avisos_gerar();
  select count(*) into v_fila from public.wa_avisos where tipo = 'n:whatsapp.sugestao';
  if (select notif_usuario_id from public.wa_avisos_config) is not null and v_fila < 1 then raise exception 'FALHOU: o aviso devia ir para a fila do grupo'; end if;
  raise notice 'OK - aviso na fila do grupo do WhatsApp';
  select count(*) into v_err from public.error_logs where code = 'WA_SUGESTAO_AVISO_FAILED' and occurred_at > now() - interval '1 minute';
  if v_err > 0 then raise exception 'FALHOU: o aviso deu erro'; end if;
  if pg_get_functiondef('private.wa_client_health_apply_impl(uuid,text)'::regprocedure) not like '%(''admin'', ''gestor'')%' then
    raise exception 'FALHOU: WhatsApp caído devia avisar gestor';
  end if;
  raise notice 'OK - WhatsApp caído avisa administrador, gestor e AM';
end $$;
rollback;
