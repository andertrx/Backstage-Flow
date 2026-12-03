-- Etapa 57 (03/12/2026) — Aviso quando um cliente fica VERMELHO no "Último contato" (5 dias ou mais sem mensagem no grupo).
-- Pedido do Ander: "todo cliente que ficar em vermelho, a gente recebe uma notificação".
--   * Quem recebe: administrador, gestor e o Account Manager do cliente (os mesmos que veem o quadro).
--   * Uma notificação por "episódio": o aviso leva a data da última mensagem, então só se repete se o cliente voltar a falar e,
--     depois, ficar de novo 5 dias sem contato. Nada de aviso diário repetido.
--   * Verificação às 8h07 e 16h07 (Brasília). O quadro mostra a mesma coisa o tempo todo.
--   * Cliente sem nenhuma informação (cinza) não avisa. Falha num cliente nunca impede os outros (vai para error_logs).

alter table public.ops_notifications drop constraint ops_notifications_kind_check;
alter table public.ops_notifications add constraint ops_notifications_kind_check check (kind = any (array[
  'tarefa.atribuida', 'tarefa.mencao', 'tarefa.comentario', 'tarefa.concluida', 'tarefa.prazo', 'tarefa.atrasada',
  'reuniao.convite', 'reuniao.hoje', 'reuniao.item', 'cliente.am', 'lead.responsavel', 'envio.aprovar', 'cliente.reuniao',
  'whatsapp.caiu', 'whatsapp.voltou', 'whatsapp.sugestao', 'cliente.contato_vermelho']));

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
           max(greatest(t.ultima_voce_em, t.ultima_time_em, t.ultima_cliente_em, t.ultima_manual_em)) as ultima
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

select cron.schedule('contato-vermelho', '7 11,19 * * *', $$select private.contato_vermelho_avisar()$$);
