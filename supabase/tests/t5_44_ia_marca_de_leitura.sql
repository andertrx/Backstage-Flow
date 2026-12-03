-- Teste da T5.44: marca de leitura da IA de vendas, período do botão manual e contagem.
-- Roda numa transação desfeita (termina com "R: N verificações OK", que desfaz tudo).
-- Precisa de: 1 admin ativo, 1 visualizador ativo e 1 cliente ativo.
do $$
declare
  v_admin uuid; v_visu uuid; v_a uuid; v_ct uuid; v_id uuid; v_r jsonb; v_ok integer := 0; v_b jsonb;
  v_wa text := encode(extensions.digest('5545999997777', 'sha256'), 'hex');
  v_today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select id into v_admin from public.profiles where role = 'admin' and active order by created_at limit 1;
  select id into v_visu from public.profiles where role = 'visualizador' and active order by created_at limit 1;
  select id into v_a from public.clients where status <> 'encerrado' and excluded_at is null order by created_at limit 1;
  insert into public.tracking_containers (client_id, name, allowed_domains, test_mode) values (v_a, 'teste-marca', '{marca.test}', false) returning id into v_ct;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  v_r := public.wa_unofficial_save(v_ct, '45999992222');
  v_id := (v_r ->> 'id')::uuid;
  perform public.wa_unofficial_set_enabled(v_id, true);
  perform public.wa_unofficial_set_store(v_id, true, true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'postgres', true);
  update public.tracking_whatsapp_connections set ai_suggest = true where id = v_id;
  -- apaga do lote as conversas reais do cliente escolhido (só dentro desta transação)
  delete from public.tracking_wa_messages where client_id = v_a;
  insert into public.tracking_wa_messages (client_id, connection_id, wa_hash, direction, message_key, at, body)
  values (v_a, v_id, v_wa, 'recebida', left(encode(extensions.digest('t544k1', 'sha256'), 'hex'), 40), now() - interval '30 hours', 'Oi, quero comprar'),
         (v_a, v_id, v_wa, 'enviada', left(encode(extensions.digest('t544k2', 'sha256'), 'hex'), 40), now() - interval '29 hours', 'Pode pagar no PIX');

  -- 1. Conversa nunca lida entra no lote, com as mensagens em ordem
  v_b := public.wa_ai_batch_v2(jsonb_build_object('client', v_a, 'from', now() - interval '72 hours', 'to', now()));
  if (v_b ->> 'pendentes')::int <> 1 or jsonb_array_length(v_b -> 'lote' -> 0 -> 'messages') <> 2 then raise exception 'lote: %', v_b; end if;
  v_ok := v_ok + 1;

  -- 2. Depois da marca, sai do lote (não relê)
  perform public.wa_ai_mark(jsonb_build_object('connection_id', v_id, 'wa_hash', v_wa, 'last_at', v_b -> 'lote' -> 0 ->> 'last_at'));
  v_b := public.wa_ai_batch_v2(jsonb_build_object('client', v_a, 'from', now() - interval '72 hours', 'to', now()));
  if (v_b ->> 'pendentes')::int <> 0 then raise exception 'lida não volta: %', v_b; end if;
  v_ok := v_ok + 1;

  -- 3. Mensagem nova → volta para o lote, com a conversa inteira (contexto)
  insert into public.tracking_wa_messages (client_id, connection_id, wa_hash, direction, message_key, at, body)
  values (v_a, v_id, v_wa, 'recebida', left(encode(extensions.digest('t544k3', 'sha256'), 'hex'), 40), now() - interval '1 hour', 'Paguei, segue o comprovante');
  v_b := public.wa_ai_batch_v2(jsonb_build_object('client', v_a, 'from', now() - interval '72 hours', 'to', now()));
  if (v_b ->> 'pendentes')::int <> 1 or jsonb_array_length(v_b -> 'lote' -> 0 -> 'messages') <> 3 then raise exception 'nova mensagem: %', v_b; end if;
  perform public.wa_ai_mark(jsonb_build_object('connection_id', v_id, 'wa_hash', v_wa, 'last_at', v_b -> 'lote' -> 0 ->> 'last_at'));
  v_ok := v_ok + 1;

  -- 4. Reavaliar: lê de novo as já lidas, menos as lidas nesta mesma análise
  v_b := public.wa_ai_batch_v2(jsonb_build_object('client', v_a, 'from', now() - interval '72 hours', 'to', now(), 'reavaliar', true, 'desde', now() + interval '1 second'));
  if (v_b ->> 'pendentes')::int <> 1 then raise exception 'reavaliar inclui: %', v_b; end if;
  v_b := public.wa_ai_batch_v2(jsonb_build_object('client', v_a, 'from', now() - interval '72 hours', 'to', now(), 'reavaliar', true, 'desde', now()));
  if (v_b ->> 'pendentes')::int <> 0 then raise exception 'reavaliar não repete na mesma análise: %', v_b; end if;
  v_ok := v_ok + 1;

  -- (dentro da transação o relógio não anda: a leitura passa a ser de 1 hora atrás)
  update public.wa_ai_conversas_lidas set analyzed_at = now() - interval '1 hour' where connection_id = v_id;
  -- 5. Período: até 31 dias para trás; "Até" no máximo hoje; "De" antes de "Até"
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  if public.wa_ai_count(v_a, v_today - 31, v_today, false) <> 0 or public.wa_ai_count(v_a, v_today - 31, v_today, true) <> 1 then raise exception 'contagem'; end if;
  begin perform public.wa_ai_count(v_a, v_today - 32, v_today, false); raise exception '32 dias'; exception when sqlstate '22023' then null; end;
  begin perform public.wa_ai_count(v_a, v_today, v_today + 1, false); raise exception 'futuro'; exception when sqlstate '22023' then null; end;
  begin perform public.wa_ai_count(v_a, v_today, v_today - 1, false); raise exception 'De depois de Até'; exception when sqlstate '22023' then null; end;
  -- botão sem nada novo: recusa antes de gastar
  begin perform public.wa_ai_run_now(v_a, v_today - 3, v_today, false); raise exception 'sem conversa nova não roda'; exception when sqlstate '22023' then null; end;
  v_ok := v_ok + 1;

  -- 6. Quem pode: visualizador que não é AM não conta; ninguém da tela lê o lote, grava marca ou continua a rodada
  perform set_config('request.jwt.claims', json_build_object('sub', v_visu, 'role', 'authenticated')::text, true);
  begin perform public.wa_ai_count(v_a); raise exception 'visualizador não conta'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  begin perform public.wa_ai_batch_v2('{}'); raise exception 'lote só servidor'; exception when insufficient_privilege then null; end;
  begin perform public.wa_ai_mark('{}'); raise exception 'marca só servidor'; exception when insufficient_privilege then null; end;
  begin perform public.wa_ai_continue('{}'); raise exception 'continuar só servidor'; exception when insufficient_privilege then null; end;
  v_ok := v_ok + 1;

  raise exception 'R: % verificações OK', v_ok;
end $$;
