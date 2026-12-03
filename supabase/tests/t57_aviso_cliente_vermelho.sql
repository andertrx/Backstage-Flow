-- Etapa 57 — aviso quando o cliente fica vermelho no "Último contato". Roda numa transação desfeita.
begin;

do $$
declare
  v_cli uuid; v_grupo text := 't57-grupo@g.us'; v_n int; v_antes int; v_depois int; v_erros int;
begin
  select id into v_cli from public.clients where status = 'ativo' limit 1;
  if v_cli is null then raise exception 'sem cliente ativo para testar'; end if;
  delete from public.ops_notifications where dedupe_key like 'contato.vermelho.%';
  insert into public.wa_grupos (grupo_id, nome, cliente_id) values (v_grupo, 'T57', v_cli) on conflict do nothing;
  insert into public.wa_grupo_contato (cliente_id, grupo_id, ultima_cliente_em)
    values (v_cli, v_grupo, now() - interval '7 days')
    on conflict (cliente_id, grupo_id) do update set ultima_cliente_em = excluded.ultima_cliente_em;
  select count(*) into v_erros from public.error_logs where code = 'CONTATO_VERMELHO_AVISO_FAILED';

  perform private.contato_vermelho_avisar();
  select count(*) into v_antes from public.ops_notifications where kind = 'cliente.contato_vermelho' and dedupe_key like 'contato.vermelho.' || v_cli || '.%';
  if v_antes < 1 then raise exception 'F1: nenhum aviso criado'; end if;

  perform private.contato_vermelho_avisar();
  select count(*) into v_depois from public.ops_notifications where kind = 'cliente.contato_vermelho' and dedupe_key like 'contato.vermelho.' || v_cli || '.%';
  if v_depois <> v_antes then raise exception 'F2: aviso repetido (% -> %)', v_antes, v_depois; end if;

  update public.wa_grupo_contato set ultima_cliente_em = now() where cliente_id = v_cli and grupo_id = v_grupo;
  delete from public.ops_notifications where dedupe_key like 'contato.vermelho.' || v_cli || '.%';
  perform private.contato_vermelho_avisar();
  select count(*) into v_n from public.ops_notifications where dedupe_key like 'contato.vermelho.' || v_cli || '.%';
  if v_n <> 0 then raise exception 'F3: cliente em dia não deveria avisar'; end if;

  if (select count(*) from public.error_logs where code = 'CONTATO_VERMELHO_AVISO_FAILED') <> v_erros then raise exception 'F4: falha registrada'; end if;
  raise exception 'R: 4 verificações OK';
end $$;

rollback;
