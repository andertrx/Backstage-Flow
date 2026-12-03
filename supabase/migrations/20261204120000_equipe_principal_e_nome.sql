-- Etapa 58 (03/12/2026) — Número principal e nome de quem mandou, no "Último contato".
-- Pedido do Ander: cadastrar o número principal dele e os do pessoal da agência, cada um com o nome; o quadro passa a dizer
-- "fulano mandou mensagem". O que não estiver na lista é o cliente.
-- Privacidade: guardamos só QUEM da agência foi (uma ligação com o cadastro da equipe), nunca texto nem telefone inteiro.
-- Participante que não é da equipe continua sem nome, telefone ou texto guardados.

-- 1) Quem é o principal (o dono do número conectado; a mensagem dele aparece como "você/principal"). No máximo um ativo.
alter table public.wa_equipe_numeros add column principal boolean not null default false;
comment on column public.wa_equipe_numeros.principal is 'Etapa 58: número principal da agência (o do Ander). Mensagem dele ou do número conectado conta como "principal"; os demais cadastrados contam como time.';
create unique index wa_equipe_numeros_principal_ativo on public.wa_equipe_numeros (principal) where principal and arquivado_em is null;

-- 2) Quem da agência mandou a última mensagem de cada lado (só a ligação com o cadastro; sem texto e sem telefone).
alter table public.wa_grupo_contato
  add column ultima_voce_por uuid references public.wa_equipe_numeros (id) on delete set null,
  add column ultima_time_por uuid references public.wa_equipe_numeros (id) on delete set null;
create index wa_grupo_contato_voce_por_idx on public.wa_grupo_contato (ultima_voce_por);
create index wa_grupo_contato_time_por_idx on public.wa_grupo_contato (ultima_time_por);

-- 3) Registrar mensagem: o número principal vira "voce"; os outros cadastrados, "time"; o resto, "cliente".
create or replace function public.wa_grupo_contato_registrar(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_grupo text := p ->> 'grupo_id';
  v_at timestamptz;
  v_me boolean := coalesce((p ->> 'from_me')::boolean, false);
  v_cauda text := nullif(p ->> 'cauda', '');
  v_lado text;
  v_por uuid;
  v_principal boolean := false;
  g record;
  v_n int := 0;
begin
  if v_grupo is null or v_grupo !~ '^[0-9A-Za-z._-]{5,60}@g\.us$' then return 'invalido'; end if;
  begin v_at := (p ->> 'at')::timestamptz; exception when others then return 'invalido'; end;
  if v_at is null or v_at > now() + interval '5 minutes' or v_at < now() - interval '60 days' then return 'fora_do_prazo'; end if;
  if v_cauda is not null and v_cauda !~ '^[0-9]{8}$' then v_cauda := null; end if;

  -- Relatório automático: mensagem nossa que saiu junto (3 min) com um disparo da fila para este grupo.
  if v_me and exists (select 1 from public.wa_disparos d where d.grupo_id = v_grupo and d.status in ('enviando', 'enviado')
                        and coalesce(d.enviado_em, d.atualizado_em) between v_at - interval '3 minutes' and v_at + interval '3 minutes') then
    return 'automatico';
  end if;

  if v_cauda is not null then
    select e.id, e.principal into v_por, v_principal from public.wa_equipe_numeros e where e.cauda = v_cauda and e.arquivado_em is null;
  end if;
  if v_me and v_por is null then
    -- Mensagem do número conectado: é o principal (se já estiver cadastrado).
    select e.id into v_por from public.wa_equipe_numeros e where e.principal and e.arquivado_em is null;
    v_principal := true;
  end if;
  v_lado := case when v_me or coalesce(v_principal, false) then 'voce' when v_por is not null then 'time' else 'cliente' end;

  for g in select w.cliente_id from public.wa_grupos w join public.clients c on c.id = w.cliente_id
            where w.grupo_id = v_grupo and w.desvinculado_em is null and c.status = 'ativo' loop
    insert into public.wa_grupo_contato as t (cliente_id, grupo_id, ultima_voce_em, ultima_time_em, ultima_cliente_em, ultima_voce_por, ultima_time_por, atualizado_em)
    values (g.cliente_id, v_grupo,
            case when v_lado = 'voce' then v_at end, case when v_lado = 'time' then v_at end, case when v_lado = 'cliente' then v_at end,
            case when v_lado = 'voce' then v_por end, case when v_lado = 'time' then v_por end, now())
    on conflict (cliente_id, grupo_id) do update set
      ultima_voce_por   = case when excluded.ultima_voce_em > coalesce(t.ultima_voce_em, '-infinity') then excluded.ultima_voce_por else t.ultima_voce_por end,
      ultima_time_por   = case when excluded.ultima_time_em > coalesce(t.ultima_time_em, '-infinity') then excluded.ultima_time_por else t.ultima_time_por end,
      ultima_voce_em    = greatest(t.ultima_voce_em, excluded.ultima_voce_em),
      ultima_time_em    = greatest(t.ultima_time_em, excluded.ultima_time_em),
      ultima_cliente_em = greatest(t.ultima_cliente_em, excluded.ultima_cliente_em),
      atualizado_em     = now();
    v_n := v_n + 1;
  end loop;
  return case when v_n = 0 then 'grupo_fora' else v_lado end;
end $$;
revoke all on function public.wa_grupo_contato_registrar(jsonb) from public, anon, authenticated;
grant execute on function public.wa_grupo_contato_registrar(jsonb) to service_role;

-- 4) Lista para a tela: agora com o nome de quem da agência mandou (só o nome cadastrado).
drop function public.grupo_contato_lista();
drop function private.grupo_contato_lista_impl();

create or replace function private.grupo_contato_lista_impl()
returns table (cliente_id uuid, cliente_nome text, grupo_nome text, ultima_voce_em timestamptz, ultima_time_em timestamptz,
               ultima_cliente_em timestamptz, ultima_manual_em timestamptz, desde timestamptz, ultima_voce_nome text, ultima_time_nome text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, w.grupo_nome, t.ultima_voce_em, t.ultima_time_em, t.ultima_cliente_em, t.ultima_manual_em,
         greatest(w.created_at, (select value from private.app_settings where key = 'grupo_contato_desde')::timestamptz),
         ev.nome, et.nome
    from public.wa_grupos w
    join public.clients c on c.id = w.cliente_id and c.status = 'ativo'
    left join public.wa_grupo_contato t on t.cliente_id = w.cliente_id and t.grupo_id = w.grupo_id
    left join public.wa_equipe_numeros ev on ev.id = t.ultima_voce_por
    left join public.wa_equipe_numeros et on et.id = t.ultima_time_por
   where w.desvinculado_em is null and private.cliente_contato_pode_ver(c.id)
   order by c.name
$$;
revoke all on function private.grupo_contato_lista_impl() from public, anon, authenticated;
grant execute on function private.grupo_contato_lista_impl() to authenticated;

create or replace function public.grupo_contato_lista()
returns table (cliente_id uuid, cliente_nome text, grupo_nome text, ultima_voce_em timestamptz, ultima_time_em timestamptz,
               ultima_cliente_em timestamptz, ultima_manual_em timestamptz, desde timestamptz, ultima_voce_nome text, ultima_time_nome text)
language sql stable security invoker set search_path = '' as $$ select * from private.grupo_contato_lista_impl() $$;
revoke all on function public.grupo_contato_lista() from public, anon;
grant execute on function public.grupo_contato_lista() to authenticated;

-- 5) Cadastro: o número agora pode ser o principal (só um; marcar outro desmarca o anterior).
drop function public.wa_equipe_numero_salvar(text, text);
drop function private.wa_equipe_numero_salvar_impl(text, text);

create or replace function private.wa_equipe_numero_salvar_impl(p_nome text, p_telefone text, p_principal boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_dig text := regexp_replace(coalesce(p_telefone, ''), '\D', '', 'g'); v_id uuid;
begin
  if coalesce(private.current_user_role()::text, '') <> 'admin' then
    raise exception 'Só o administrador cadastra os números da equipe.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_nome, ''))) not between 1 and 80 then raise exception 'Informe o nome (até 80 letras).' using errcode = '22023'; end if;
  if char_length(v_dig) not between 10 and 15 then raise exception 'Informe o telefone com DDD (ex.: 67 99999-9999).' using errcode = '22023'; end if;
  if exists (select 1 from public.wa_equipe_numeros where cauda = right(v_dig, 8) and arquivado_em is null) then
    raise exception 'Este número já está cadastrado.' using errcode = '23505';
  end if;
  if coalesce(p_principal, false) then
    update public.wa_equipe_numeros set principal = false where principal and arquivado_em is null;
  end if;
  insert into public.wa_equipe_numeros (nome, cauda, criado_por, principal) values (btrim(p_nome), right(v_dig, 8), (select auth.uid()), coalesce(p_principal, false)) returning id into v_id;
  insert into public.audit_logs (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), 'wa_equipe.numero_salvar', 'wa_equipe_numeros', v_id::text,
          jsonb_build_object('nome', btrim(p_nome), 'final', right(v_dig, 4), 'principal', coalesce(p_principal, false)));
  return v_id;
end $$;
revoke all on function private.wa_equipe_numero_salvar_impl(text, text, boolean) from public, anon, authenticated;
grant execute on function private.wa_equipe_numero_salvar_impl(text, text, boolean) to authenticated;

create or replace function public.wa_equipe_numero_salvar(p_nome text, p_telefone text, p_principal boolean default false)
returns uuid language sql security invoker set search_path = '' as $$ select private.wa_equipe_numero_salvar_impl(p_nome, p_telefone, p_principal) $$;
revoke all on function public.wa_equipe_numero_salvar(text, text, boolean) from public, anon;
grant execute on function public.wa_equipe_numero_salvar(text, text, boolean) to authenticated;

-- 6) Tornar um número já cadastrado o principal (o anterior deixa de ser).
create or replace function private.wa_equipe_numero_principal_impl(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(private.current_user_role()::text, '') <> 'admin' then
    raise exception 'Só o administrador mexe nos números da equipe.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.wa_equipe_numeros where id = p_id and arquivado_em is null) then
    raise exception 'Número não encontrado.' using errcode = 'P0002';
  end if;
  update public.wa_equipe_numeros set principal = false where principal and arquivado_em is null and id <> p_id;
  update public.wa_equipe_numeros set principal = true where id = p_id;
  insert into public.audit_logs (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), 'wa_equipe.numero_principal', 'wa_equipe_numeros', p_id::text, '{}'::jsonb);
end $$;
revoke all on function private.wa_equipe_numero_principal_impl(uuid) from public, anon, authenticated;
grant execute on function private.wa_equipe_numero_principal_impl(uuid) to authenticated;

create or replace function public.wa_equipe_numero_principal(p_id uuid)
returns void language sql security invoker set search_path = '' as $$ select private.wa_equipe_numero_principal_impl(p_id) $$;
revoke all on function public.wa_equipe_numero_principal(uuid) from public, anon;
grant execute on function public.wa_equipe_numero_principal(uuid) to authenticated;
