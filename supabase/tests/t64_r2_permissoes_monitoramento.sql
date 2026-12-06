-- Teste da Etapa 64 R2: permissões antigas do Monitoramento retiradas, Monitoramento continua funcionando.
-- Transação desfeita (termina com "R: ..."). Precisa de 1 admin ativo.
do $$
declare v_admin uuid; n_anon int; n_extra int; n_sel int; probe int; s jsonb; a int;
begin
  select count(*) into n_anon from information_schema.role_table_grants where grantee='anon' and table_schema='public' and table_name like 'monitor\_%';
  if n_anon <> 0 then raise exception 'FALHA 1: não logados ainda têm permissão nas tabelas do Monitoramento'; end if;
  select count(*) into n_extra from information_schema.role_table_grants where grantee='authenticated' and table_schema='public' and table_name like 'monitor\_%' and privilege_type in ('TRUNCATE','TRIGGER','REFERENCES');
  if n_extra <> 0 then raise exception 'FALHA 2: logados ainda têm TRUNCATE/TRIGGER/REFERENCES'; end if;
  select count(*) into n_sel from information_schema.role_table_grants where grantee='authenticated' and table_schema='public' and table_name like 'monitor\_%' and privilege_type='SELECT';
  if n_sel <> 10 then raise exception 'FALHA 3: leitura dos logados mudou (%)', n_sel; end if;
  select count(*) into probe from pg_proc where proname='monitor_probe_tmp';
  if probe <> 0 then raise exception 'FALHA 4: função de teste ainda existe'; end if;
  select id into v_admin from public.profiles where role='admin' and active limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role','authenticated')::text, true);
  set local role authenticated;
  s := to_jsonb(public.monitor_summary(null, null));
  select count(*) into a from public.monitor_notifications_list();
  reset role;
  if s is null then raise exception 'FALHA 5: resumo do Monitoramento não respondeu'; end if;
  raise exception 'R: 5 verificações OK';
end $$;
