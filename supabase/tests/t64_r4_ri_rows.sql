-- Teste da Etapa 64 R4: private.ri_rows nova devolve exatamente o mesmo que a anterior (guardada) e mantém a permissão.
-- Transação desfeita (termina com "R: ..."). Use enquanto private.ri_rows_antes_2026_12_06 existir.
do $$
declare c uuid; x int; d int := 0; n int := 0; acl text;
begin
  for c in select distinct client_id from public.ri_snapshots loop
    n := n + 1;
    select count(*) into x from (select * from private.ri_rows(c) except all select * from private.ri_rows_antes_2026_12_06(c)) a; d := d + x;
    select count(*) into x from (select * from private.ri_rows_antes_2026_12_06(c) except all select * from private.ri_rows(c)) a; d := d + x;
  end loop;
  if d <> 0 then raise exception 'FALHA 1: % linha(s) diferentes entre a versão nova e a anterior', d; end if;
  select coalesce(array_to_string(proacl, ','), '') into acl from pg_proc where oid = 'private.ri_rows'::regproc;
  if acl <> 'postgres=X/postgres' then raise exception 'FALHA 2: permissão mudou (%)', acl; end if;
  raise exception 'R: 2 verificações OK (% clientes comparados linha por linha)', n;
end $$;
