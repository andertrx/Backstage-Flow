-- Teste da Etapa 64, R8: "ações por tipo" só aparecem quando o detalhe cobre o período. Transação desfeita ("R: N verificações OK").
-- Dados de mentira (cliente e conta próprios); precisa da migração 20261206150000 aplicada.
do $$
declare
  v_cli uuid := '00000000-0000-0000-0000-0000064a0001'; v_acc uuid := '00000000-0000-0000-0000-0000064a0002';
  v_camp uuid := '00000000-0000-0000-0000-0000064a0003'; v_ok int := 0; r record; v_n int; d date;
begin
  insert into public.clients (id, name, timezone) values (v_cli, 'Cliente T64R8', 'America/Sao_Paulo');
  insert into public.ad_accounts (id, platform_id, external_id, client_id, name, currency, status) values (v_acc, 'meta', '64r8001', v_cli, 'T64R8 Meta', 'BRL', 'ativa');
  insert into public.campaigns (id, ad_account_id, client_id, platform_id, external_id, name, status) values (v_camp, v_acc, v_cli, 'meta', 'c64r8', 'Camp T64R8', 'ativa');

  -- A) 01 a 07/01: 7 dias com entrega e com detalhe  -> completo
  -- B) 01 a 07/02: 7 dias com entrega, detalhe em 3     -> parcial (some)
  -- C) 01 a 10/03: 10 dias com entrega, detalhe em 9    -> dentro da tolerância de 90% (aparece)
  -- D) 01 a 07/04: 7 dias SEM entrega e sem detalhe     -> nada a mostrar, não é "parcial"
  for d in select generate_series('2026-01-01'::date, '2026-01-07'::date, '1 day')::date loop
    insert into public.metrics_daily (date, ad_account_id, level, entity_external_id, client_id, platform_id, currency, spend_micros, impressions, clicks, raw_actions, hash)
      values (d, v_acc, 'account', '64r8001', v_cli, 'meta', 'BRL', 1000000, 1000, 50, '{"actions":[{"action_type":"lead","value":"2"}]}', md5(random()::text));
    insert into public.metrics_daily (date, ad_account_id, level, entity_external_id, client_id, platform_id, campaign_id, currency, spend_micros, impressions, clicks, raw_actions, hash)
      values (d, v_acc, 'campaign', 'c64r8', v_cli, 'meta', v_camp, 'BRL', 1000000, 1000, 50, '{"actions":[{"action_type":"lead","value":"2"}]}', md5(random()::text));
  end loop;
  for d in select generate_series('2026-02-01'::date, '2026-02-07'::date, '1 day')::date loop
    insert into public.metrics_daily (date, ad_account_id, level, entity_external_id, client_id, platform_id, currency, spend_micros, impressions, clicks, raw_actions, hash)
      values (d, v_acc, 'account', '64r8001', v_cli, 'meta', 'BRL', 1000000, 1000, 50, case when d <= '2026-02-03' then '{"actions":[{"action_type":"lead","value":"2"}]}'::jsonb end, md5(random()::text));
    insert into public.metrics_daily (date, ad_account_id, level, entity_external_id, client_id, platform_id, campaign_id, currency, spend_micros, impressions, clicks, raw_actions, hash)
      values (d, v_acc, 'campaign', 'c64r8', v_cli, 'meta', v_camp, 'BRL', 1000000, 1000, 50, case when d <= '2026-02-03' then '{"actions":[{"action_type":"lead","value":"2"}]}'::jsonb end, md5(random()::text));
  end loop;
  for d in select generate_series('2026-03-01'::date, '2026-03-10'::date, '1 day')::date loop
    insert into public.metrics_daily (date, ad_account_id, level, entity_external_id, client_id, platform_id, currency, spend_micros, impressions, clicks, raw_actions, hash)
      values (d, v_acc, 'account', '64r8001', v_cli, 'meta', 'BRL', 1000000, 1000, 50, case when d <> '2026-03-05' then '{"actions":[{"action_type":"lead","value":"2"}]}'::jsonb end, md5(random()::text));
  end loop;
  for d in select generate_series('2026-04-01'::date, '2026-04-07'::date, '1 day')::date loop
    insert into public.metrics_daily (date, ad_account_id, level, entity_external_id, client_id, platform_id, currency, spend_micros, impressions, clicks, raw_actions, hash)
      values (d, v_acc, 'account', '64r8001', v_cli, 'meta', 'BRL', 0, 0, 0, null, md5(random()::text));
  end loop;

  -- 1. Período completo: mostra as ações (7 dias x 2 = 14) e informa a cobertura
  select * into r from public.client_report_accounts(v_cli, '2026-01-01', '2026-01-07') where ad_account_id = v_acc;
  if (r.cur -> 'actions' ->> 'lead')::numeric <> 14 or (r.cur ->> 'actions_days')::int <> 7 or (r.cur ->> 'delivery_days')::int <> 7 then
    raise exception 'FALHA 1: período completo deveria mostrar as ações (%)', r.cur;
  end if;
  v_ok := v_ok + 1;

  -- 2. Período parcial (3 de 7 dias): ações somem, o resto continua igual (gasto 7.000.000)
  select * into r from public.client_report_accounts(v_cli, '2026-02-01', '2026-02-07') where ad_account_id = v_acc;
  if r.cur -> 'actions' is distinct from 'null'::jsonb and r.cur -> 'actions' is not null then raise exception 'FALHA 2a: ações parciais apareceram (%)', r.cur; end if;
  if (r.cur ->> 'spend_micros')::bigint <> 7000000 or (r.cur ->> 'actions_days')::int <> 3 or (r.cur ->> 'delivery_days')::int <> 7 then
    raise exception 'FALHA 2b: gasto ou cobertura errados (%)', r.cur;
  end if;
  v_ok := v_ok + 1;

  -- 3. Tolerância: 9 de 10 dias com detalhe (90%) ainda mostra (9 x 2 = 18)
  select * into r from public.client_report_accounts(v_cli, '2026-03-01', '2026-03-10') where ad_account_id = v_acc;
  if (r.cur -> 'actions' ->> 'lead')::numeric <> 18 then raise exception 'FALHA 3: 90%% de cobertura deveria mostrar (%)', r.cur; end if;
  v_ok := v_ok + 1;

  -- 4. Sem entrega nenhuma: não há ação a mostrar e nada quebra
  select * into r from public.client_report_accounts(v_cli, '2026-04-01', '2026-04-07') where ad_account_id = v_acc;
  if (r.cur ->> 'delivery_days')::int <> 0 or (r.cur ->> 'spend_micros')::bigint <> 0 then raise exception 'FALHA 4: período sem entrega (%)', r.cur; end if;
  v_ok := v_ok + 1;

  -- 5. Período que cruza o completo e o parcial (07/01 a 03/02 seria 4 dias... usa 05/01 a 07/02): cobertura 5 de 14 -> some
  select * into r from public.client_report_accounts(v_cli, '2026-01-25', '2026-02-07') where ad_account_id = v_acc;
  if r.cur ->> 'actions_days' is null or (r.cur -> 'actions') is not null and (r.cur -> 'actions') <> 'null'::jsonb then raise exception 'FALHA 5: período misto mostrou ações (%)', r.cur; end if;
  v_ok := v_ok + 1;

  -- 6. Campanhas: completo mostra, parcial some, gasto igual nos dois
  select count(*) into v_n from public.client_report_campaigns(v_cli, '2026-01-01', '2026-01-07') where (actions ->> 'lead')::numeric = 14;
  if v_n <> 1 then raise exception 'FALHA 6a: campanha completa sem ações'; end if;
  select * into r from public.client_report_campaigns(v_cli, '2026-02-01', '2026-02-07');
  if r.actions is not null or r.spend_micros <> 7000000 then raise exception 'FALHA 6b: campanha parcial (%, %)', r.actions, r.spend_micros; end if;
  v_ok := v_ok + 1;

  raise exception 'R: % verificações OK', v_ok;
end;
$$;
