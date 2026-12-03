-- Etapa 58 — número principal e nome de quem mandou. Roda numa transação desfeita (termina em exception de propósito).
do $$
declare
  v_cli uuid; v_g text := 't58grupo@g.us'; v_ana uuid; v_ander uuid; r text; l record;
begin
  select id into v_cli from public.clients where status = 'ativo' limit 1;
  if v_cli is null then raise exception 'sem cliente ativo para testar'; end if;
  insert into public.wa_grupos (grupo_id, grupo_nome, cliente_id) values (v_g, 'T58', v_cli);
  insert into public.wa_equipe_numeros (nome, cauda, principal) values ('Ander T58', '98886623', true) returning id into v_ander;
  insert into public.wa_equipe_numeros (nome, cauda) values ('Ana T58', '91112222') returning id into v_ana;

  -- 1) número da equipe vira "time" e guarda quem foi
  r := public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_g, 'at', now() - interval '1 hour', 'from_me', false, 'cauda', '91112222'));
  if r <> 'time' then raise exception 'F1: esperava time, veio %', r; end if;
  if (select ultima_time_por from public.wa_grupo_contato where grupo_id = v_g) is distinct from v_ana then raise exception 'F1b: quem não foi guardado'; end if;

  -- 2) mensagem do número conectado (from_me) é do principal
  r := public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_g, 'at', now() - interval '30 minutes', 'from_me', true));
  if r <> 'voce' then raise exception 'F2: esperava voce, veio %', r; end if;
  if (select ultima_voce_por from public.wa_grupo_contato where grupo_id = v_g) is distinct from v_ander then raise exception 'F2b: principal não guardado'; end if;

  -- 3) o número principal falando de outro aparelho também é "voce"
  r := public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_g, 'at', now() - interval '10 minutes', 'from_me', false, 'cauda', '98886623'));
  if r <> 'voce' then raise exception 'F3: esperava voce, veio %', r; end if;

  -- 4) número fora da lista é cliente e não guarda quem
  r := public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_g, 'at', now() - interval '5 minutes', 'from_me', false, 'cauda', '90000000'));
  if r <> 'cliente' then raise exception 'F4: esperava cliente, veio %', r; end if;

  -- 5) mensagem mais antiga não troca o "quem" da mais nova
  perform public.wa_grupo_contato_registrar(jsonb_build_object('grupo_id', v_g, 'at', now() - interval '3 hours', 'from_me', false, 'cauda', '91112222'));
  if (select ultima_time_em from public.wa_grupo_contato where grupo_id = v_g) < now() - interval '90 minutes' then raise exception 'F5: data recuou'; end if;

  -- 6) só um principal ativo
  begin
    insert into public.wa_equipe_numeros (nome, cauda, principal) values ('Outro principal', '95554444', true);
    raise exception 'F6: dois principais ativos';
  exception when unique_violation then null; end;

  raise exception 'R: 6 verificações OK';
end $$;
