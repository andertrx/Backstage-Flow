-- Etapa 60 (04/12/2026) — O aviso/relatório que o CRM manda no grupo do cliente PASSA A CONTAR como contato.
-- Antes (Etapa 56) era ignorado. Pedido do Ander: contar, mas deixar claro que foi o CRM Backstage Flow que mandou ("aviso do CRM").
--   * Novo lado "crm": coluna ultima_crm_em (só a data, como os outros lados).
--   * Os envios já feitos (wa_disparos com status "enviado") entram como ponto de partida: é dado real do banco.
--   * O aviso de cliente vermelho passa a considerar essa data também.

alter table public.wa_grupo_contato add column ultima_crm_em timestamptz;
comment on column public.wa_grupo_contato.ultima_crm_em is 'Etapa 60: data do último aviso/relatório enviado pelo CRM no grupo do cliente (aparece como "aviso do CRM"). Só a data.';

-- 1) Registrar mensagem de grupo: mensagem nossa que saiu junto (3 min) com um envio do CRM vira "crm" (antes era descartada).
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
  v_crm boolean := false;
  g record;
  v_n int := 0;
begin
  if v_grupo is null or v_grupo !~ '^[0-9A-Za-z._-]{5,60}@g\.us$' then return 'invalido'; end if;
  begin v_at := (p ->> 'at')::timestamptz; exception when others then return 'invalido'; end;
  if v_at is null or v_at > now() + interval '5 minutes' or v_at < now() - interval '60 days' then return 'fora_do_prazo'; end if;
  if v_cauda is not null and v_cauda !~ '^[0-9]{8}$' then v_cauda := null; end if;

  -- Aviso/relatório enviado pelo CRM: mensagem nossa que saiu junto (3 min) com um envio da fila para este grupo.
  if v_me and exists (select 1 from public.wa_disparos d where d.grupo_id = v_grupo and d.status in ('enviando', 'enviado')
                        and coalesce(d.enviado_em, d.atualizado_em) between v_at - interval '3 minutes' and v_at + interval '3 minutes') then
    v_crm := true;
  end if;

  if not v_crm then
    if v_cauda is not null then
      select e.id, e.principal into v_por, v_principal from public.wa_equipe_numeros e where e.cauda = v_cauda and e.arquivado_em is null;
    end if;
    if v_me and v_por is null then
      select e.id into v_por from public.wa_equipe_numeros e where e.principal and e.arquivado_em is null;
      v_principal := true;
    end if;
  end if;
  v_lado := case when v_crm then 'crm' when v_me or coalesce(v_principal, false) then 'voce' when v_por is not null then 'time' else 'cliente' end;

  for g in select w.cliente_id from public.wa_grupos w join public.clients c on c.id = w.cliente_id
            where w.grupo_id = v_grupo and w.desvinculado_em is null and c.status = 'ativo' loop
    insert into public.wa_grupo_contato as t (cliente_id, grupo_id, ultima_voce_em, ultima_time_em, ultima_cliente_em, ultima_crm_em, ultima_voce_por, ultima_time_por, atualizado_em)
    values (g.cliente_id, v_grupo,
            case when v_lado = 'voce' then v_at end, case when v_lado = 'time' then v_at end, case when v_lado = 'cliente' then v_at end, case when v_lado = 'crm' then v_at end,
            case when v_lado = 'voce' then v_por end, case when v_lado = 'time' then v_por end, now())
    on conflict (cliente_id, grupo_id) do update set
      ultima_voce_por   = case when excluded.ultima_voce_em > coalesce(t.ultima_voce_em, '-infinity') then excluded.ultima_voce_por else t.ultima_voce_por end,
      ultima_time_por   = case when excluded.ultima_time_em > coalesce(t.ultima_time_em, '-infinity') then excluded.ultima_time_por else t.ultima_time_por end,
      ultima_voce_em    = greatest(t.ultima_voce_em, excluded.ultima_voce_em),
      ultima_time_em    = greatest(t.ultima_time_em, excluded.ultima_time_em),
      ultima_cliente_em = greatest(t.ultima_cliente_em, excluded.ultima_cliente_em),
      ultima_crm_em     = greatest(t.ultima_crm_em, excluded.ultima_crm_em),
      atualizado_em     = now();
    v_n := v_n + 1;
  end loop;
  return case when v_n = 0 then 'grupo_fora' else v_lado end;
end $$;
revoke all on function public.wa_grupo_contato_registrar(jsonb) from public, anon, authenticated;
grant execute on function public.wa_grupo_contato_registrar(jsonb) to service_role;

-- 2) Ponto de partida: os envios do CRM já feitos (status "enviado") nos grupos hoje ligados a clientes ativos.
insert into public.wa_grupo_contato as t (cliente_id, grupo_id, ultima_crm_em)
select w.cliente_id, w.grupo_id, max(coalesce(d.enviado_em, d.atualizado_em))
  from public.wa_disparos d
  join public.wa_grupos w on w.grupo_id = d.grupo_id and w.cliente_id = d.cliente_id and w.desvinculado_em is null
  join public.clients c on c.id = w.cliente_id and c.status = 'ativo'
 where d.status = 'enviado'
 group by w.cliente_id, w.grupo_id
on conflict (cliente_id, grupo_id) do update set ultima_crm_em = greatest(t.ultima_crm_em, excluded.ultima_crm_em);

-- 3) Lista para a tela (com a data do último aviso do CRM).
drop function public.grupo_contato_lista();
drop function private.grupo_contato_lista_impl();

create or replace function private.grupo_contato_lista_impl()
returns table (cliente_id uuid, cliente_nome text, grupo_nome text, ultima_voce_em timestamptz, ultima_time_em timestamptz,
               ultima_cliente_em timestamptz, ultima_manual_em timestamptz, desde timestamptz, ultima_voce_nome text, ultima_time_nome text,
               ultima_crm_em timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, w.grupo_nome, t.ultima_voce_em, t.ultima_time_em, t.ultima_cliente_em, t.ultima_manual_em,
         greatest(w.created_at, (select value from private.app_settings where key = 'grupo_contato_desde')::timestamptz),
         ev.nome, et.nome, t.ultima_crm_em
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
               ultima_cliente_em timestamptz, ultima_manual_em timestamptz, desde timestamptz, ultima_voce_nome text, ultima_time_nome text,
               ultima_crm_em timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.grupo_contato_lista_impl() $$;
revoke all on function public.grupo_contato_lista() from public, anon;
grant execute on function public.grupo_contato_lista() to authenticated;

-- 4) Aviso de cliente vermelho: também considera o último aviso do CRM.
create or replace function private.contato_vermelho_avisar()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  c record;
  u record;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_dias int;
  v_n int := 0;
begin
  for c in
    select cl.id, cl.name,
           max(greatest(t.ultima_voce_em, t.ultima_time_em, t.ultima_cliente_em, t.ultima_manual_em, t.ultima_crm_em)) as ultima
      from public.wa_grupos w
      join public.clients cl on cl.id = w.cliente_id and cl.status = 'ativo'
      join public.wa_grupo_contato t on t.cliente_id = w.cliente_id and t.grupo_id = w.grupo_id
     where w.desvinculado_em is null
     group by cl.id, cl.name
  loop
    begin
      if c.ultima is null then continue; end if;
      v_dias := v_hoje - (c.ultima at time zone 'America/Sao_Paulo')::date;
      if v_dias < 5 then continue; end if;
      for u in
        select p.id from public.profiles p
         where p.active and (p.role in ('admin', 'gestor')
            or exists (select 1 from public.ops_client_ops o where o.client_id = c.id and o.am_user_id = p.id))
      loop
        perform private.ops_notify(
          u.id, 'cliente.contato_vermelho',
          'Sem contato há ' || v_dias || ' dias: ' || c.name,
          'A última mensagem no grupo do cliente foi em ' || to_char(c.ultima at time zone 'America/Sao_Paulo', 'DD/MM') || '. Vale falar com ele.',
          '/relacionamento',
          'contato.vermelho.' || c.id || '.' || to_char(c.ultima at time zone 'America/Sao_Paulo', 'YYYYMMDD'));
      end loop;
      v_n := v_n + 1;
    exception when others then
      insert into public.error_logs (source, code, technical, context, client_id)
      values ('servidor', 'CONTATO_VERMELHO_AVISO_FAILED', left(sqlerrm, 500), jsonb_build_object('funcao', 'contato_vermelho_avisar'), c.id);
    end;
  end loop;
  return v_n;
end;
$$;
revoke all on function private.contato_vermelho_avisar() from public, anon, authenticated;
