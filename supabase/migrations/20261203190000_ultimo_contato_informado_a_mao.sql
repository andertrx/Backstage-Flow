-- Etapa 56 (03/12/2026) — Último contato "informado à mão": ponto de partida dos primeiros dias, porque o servidor de WhatsApp
-- não guarda o passado dos grupos. O Ander manda a lista e ela é gravada aqui; as mensagens reais mais novas passam por cima sozinhas.
alter table public.wa_grupo_contato add column ultima_manual_em timestamptz;
comment on column public.wa_grupo_contato.ultima_manual_em is 'Etapa 56: data do último contato informada à mão pelo Ander (ponto de partida dos primeiros dias). As mensagens reais mais novas passam por cima sozinhas.';

drop function public.grupo_contato_lista();
drop function private.grupo_contato_lista_impl();

create or replace function private.grupo_contato_lista_impl()
returns table (cliente_id uuid, cliente_nome text, grupo_nome text, ultima_voce_em timestamptz, ultima_time_em timestamptz,
               ultima_cliente_em timestamptz, ultima_manual_em timestamptz, desde timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, w.grupo_nome, t.ultima_voce_em, t.ultima_time_em, t.ultima_cliente_em, t.ultima_manual_em,
         greatest(w.created_at, (select value from private.app_settings where key = 'grupo_contato_desde')::timestamptz)
    from public.wa_grupos w
    join public.clients c on c.id = w.cliente_id and c.status = 'ativo'
    left join public.wa_grupo_contato t on t.cliente_id = w.cliente_id and t.grupo_id = w.grupo_id
   where w.desvinculado_em is null and private.cliente_contato_pode_ver(c.id)
   order by c.name
$$;
revoke all on function private.grupo_contato_lista_impl() from public, anon, authenticated;
grant execute on function private.grupo_contato_lista_impl() to authenticated;

create or replace function public.grupo_contato_lista()
returns table (cliente_id uuid, cliente_nome text, grupo_nome text, ultima_voce_em timestamptz, ultima_time_em timestamptz,
               ultima_cliente_em timestamptz, ultima_manual_em timestamptz, desde timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.grupo_contato_lista_impl() $$;
revoke all on function public.grupo_contato_lista() from public, anon;
grant execute on function public.grupo_contato_lista() to authenticated;
