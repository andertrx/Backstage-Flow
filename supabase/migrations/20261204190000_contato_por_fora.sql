-- Etapa 61 (04/12/2026) — Contato por fora do WhatsApp, registrado à mão (ligação, reunião, presencial, e-mail, outro).
-- Pedido do Ander: "quando eu fizer um contato por fora, uma ligação, não aparece no WhatsApp; quero adicionar manualmente".
--   * Cada contato fica guardado como histórico (data, tipo, quem registrou, observação curta opcional). Errou? Arquiva ("desfazer"); nunca se apaga.
--   * Conta para a cor do Relacionamento e para o aviso de cliente vermelho, e aparece identificado ("há 1 dia · ligação").
--   * Quem registra: administrador, gestor e o Account Manager do cliente (os mesmos que veem o Último contato).
--   * A observação NÃO vai para auditoria nem para log.

create table public.cliente_contatos_externos (
  id           uuid primary key default gen_random_uuid(),
  cliente_id   uuid not null references public.clients (id),
  tipo         text not null check (tipo in ('ligacao', 'reuniao', 'presencial', 'email', 'outro')),
  ocorreu_em   timestamptz not null,
  observacao   text check (observacao is null or char_length(observacao) <= 200),
  criado_por   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  arquivado_em timestamptz,
  arquivado_por uuid references auth.users (id) on delete set null
);
comment on table public.cliente_contatos_externos is 'Etapa 61: contatos com o cliente feitos fora do WhatsApp (ligação, reunião...), registrados à mão. Histórico: arquivar em vez de apagar; guardado enquanto o cliente existir.';
create index cliente_contatos_externos_cliente_idx on public.cliente_contatos_externos (cliente_id, ocorreu_em desc) where arquivado_em is null;
create index cliente_contatos_externos_criado_por_idx on public.cliente_contatos_externos (criado_por);
create index cliente_contatos_externos_arquivado_por_idx on public.cliente_contatos_externos (arquivado_por);
alter table public.cliente_contatos_externos enable row level security;
revoke all on table public.cliente_contatos_externos from anon, authenticated;

-- 1) Registrar
create or replace function private.contato_externo_salvar_impl(p_cliente uuid, p_tipo text, p_em timestamptz, p_obs text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_obs text := nullif(btrim(coalesce(p_obs, '')), '');
begin
  if (select auth.uid()) is null or not private.cliente_contato_pode_ver(p_cliente) then
    raise exception 'Você não pode registrar contato deste cliente.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.clients where id = p_cliente and status = 'ativo') then
    raise exception 'Cliente não encontrado ou inativo.' using errcode = 'P0002';
  end if;
  if p_tipo is null or p_tipo not in ('ligacao', 'reuniao', 'presencial', 'email', 'outro') then
    raise exception 'Escolha o tipo do contato.' using errcode = '22023';
  end if;
  if p_em is null or p_em > now() + interval '5 minutes' then
    raise exception 'A data do contato não pode estar no futuro.' using errcode = '22023';
  end if;
  if p_em < now() - interval '90 days' then
    raise exception 'Só dá para registrar contatos dos últimos 90 dias.' using errcode = '22023';
  end if;
  if v_obs is not null and char_length(v_obs) > 200 then
    raise exception 'A observação pode ter até 200 letras.' using errcode = '22023';
  end if;
  insert into public.cliente_contatos_externos (cliente_id, tipo, ocorreu_em, observacao, criado_por)
  values (p_cliente, p_tipo, p_em, v_obs, (select auth.uid())) returning id into v_id;
  insert into public.audit_logs (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), 'contato_externo.salvar', 'cliente_contatos_externos', v_id::text, jsonb_build_object('cliente_id', p_cliente, 'tipo', p_tipo));
  return v_id;
end $$;
revoke all on function private.contato_externo_salvar_impl(uuid, text, timestamptz, text) from public, anon, authenticated;
grant execute on function private.contato_externo_salvar_impl(uuid, text, timestamptz, text) to authenticated;

create or replace function public.contato_externo_salvar(p_cliente uuid, p_tipo text, p_em timestamptz, p_obs text default null)
returns uuid language sql security invoker set search_path = '' as $$ select private.contato_externo_salvar_impl(p_cliente, p_tipo, p_em, p_obs) $$;
revoke all on function public.contato_externo_salvar(uuid, text, timestamptz, text) from public, anon;
grant execute on function public.contato_externo_salvar(uuid, text, timestamptz, text) to authenticated;

-- 2) Arquivar ("desfazer"): o registro continua no histórico, mas deixa de contar
create or replace function private.contato_externo_arquivar_impl(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cli uuid;
begin
  select cliente_id into v_cli from public.cliente_contatos_externos where id = p_id and arquivado_em is null;
  if v_cli is null then raise exception 'Contato não encontrado.' using errcode = 'P0002'; end if;
  if (select auth.uid()) is null or not private.cliente_contato_pode_ver(v_cli) then
    raise exception 'Você não pode mexer no contato deste cliente.' using errcode = '42501';
  end if;
  update public.cliente_contatos_externos set arquivado_em = now(), arquivado_por = (select auth.uid()) where id = p_id;
  insert into public.audit_logs (actor_id, action, target_type, target_id, details)
  values ((select auth.uid()), 'contato_externo.arquivar', 'cliente_contatos_externos', p_id::text, jsonb_build_object('cliente_id', v_cli));
end $$;
revoke all on function private.contato_externo_arquivar_impl(uuid) from public, anon, authenticated;
grant execute on function private.contato_externo_arquivar_impl(uuid) to authenticated;

create or replace function public.contato_externo_arquivar(p_id uuid)
returns void language sql security invoker set search_path = '' as $$ select private.contato_externo_arquivar_impl(p_id) $$;
revoke all on function public.contato_externo_arquivar(uuid) from public, anon;
grant execute on function public.contato_externo_arquivar(uuid) to authenticated;

-- 3) Últimos contatos por fora de um cliente (os 10 mais recentes que ainda contam)
create or replace function private.contato_externo_lista_impl(p_cliente uuid)
returns table (id uuid, tipo text, ocorreu_em timestamptz, observacao text, registrado_por text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.id, e.tipo, e.ocorreu_em, e.observacao, p.full_name, e.created_at
    from public.cliente_contatos_externos e
    left join public.profiles p on p.id = e.criado_por
   where e.cliente_id = p_cliente and e.arquivado_em is null and private.cliente_contato_pode_ver(p_cliente)
   order by e.ocorreu_em desc, e.created_at desc limit 10
$$;
revoke all on function private.contato_externo_lista_impl(uuid) from public, anon, authenticated;
grant execute on function private.contato_externo_lista_impl(uuid) to authenticated;

create or replace function public.contato_externo_lista(p_cliente uuid)
returns table (id uuid, tipo text, ocorreu_em timestamptz, observacao text, registrado_por text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.contato_externo_lista_impl(p_cliente) $$;
revoke all on function public.contato_externo_lista(uuid) from public, anon;
grant execute on function public.contato_externo_lista(uuid) to authenticated;

-- 4) Lista do Relacionamento: com o contato por fora mais recente de cada cliente
drop function public.grupo_contato_lista();
drop function private.grupo_contato_lista_impl();

create or replace function private.grupo_contato_lista_impl()
returns table (cliente_id uuid, cliente_nome text, grupo_nome text, ultima_voce_em timestamptz, ultima_time_em timestamptz,
               ultima_cliente_em timestamptz, ultima_manual_em timestamptz, desde timestamptz, ultima_voce_nome text, ultima_time_nome text,
               ultima_crm_em timestamptz, ultima_externo_em timestamptz, ultima_externo_tipo text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, w.grupo_nome, t.ultima_voce_em, t.ultima_time_em, t.ultima_cliente_em, t.ultima_manual_em,
         greatest(w.created_at, (select value from private.app_settings where key = 'grupo_contato_desde')::timestamptz),
         ev.nome, et.nome, t.ultima_crm_em, x.ocorreu_em, x.tipo
    from public.wa_grupos w
    join public.clients c on c.id = w.cliente_id and c.status = 'ativo'
    left join public.wa_grupo_contato t on t.cliente_id = w.cliente_id and t.grupo_id = w.grupo_id
    left join public.wa_equipe_numeros ev on ev.id = t.ultima_voce_por
    left join public.wa_equipe_numeros et on et.id = t.ultima_time_por
    left join lateral (select e.ocorreu_em, e.tipo from public.cliente_contatos_externos e
                        where e.cliente_id = c.id and e.arquivado_em is null order by e.ocorreu_em desc, e.created_at desc limit 1) x on true
   where w.desvinculado_em is null and private.cliente_contato_pode_ver(c.id)
   order by c.name
$$;
revoke all on function private.grupo_contato_lista_impl() from public, anon, authenticated;
grant execute on function private.grupo_contato_lista_impl() to authenticated;

create or replace function public.grupo_contato_lista()
returns table (cliente_id uuid, cliente_nome text, grupo_nome text, ultima_voce_em timestamptz, ultima_time_em timestamptz,
               ultima_cliente_em timestamptz, ultima_manual_em timestamptz, desde timestamptz, ultima_voce_nome text, ultima_time_nome text,
               ultima_crm_em timestamptz, ultima_externo_em timestamptz, ultima_externo_tipo text)
language sql stable security invoker set search_path = '' as $$ select * from private.grupo_contato_lista_impl() $$;
revoke all on function public.grupo_contato_lista() from public, anon;
grant execute on function public.grupo_contato_lista() to authenticated;

-- 5) Aviso de cliente vermelho: também considera o contato por fora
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
           greatest(max(greatest(t.ultima_voce_em, t.ultima_time_em, t.ultima_cliente_em, t.ultima_manual_em, t.ultima_crm_em)),
                    (select max(e.ocorreu_em) from public.cliente_contatos_externos e where e.cliente_id = cl.id and e.arquivado_em is null)) as ultima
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
