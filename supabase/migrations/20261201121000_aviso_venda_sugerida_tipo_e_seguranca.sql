-- 01/12/2026: complemento da migração anterior.
-- a) ops_notifications aceita o tipo novo whatsapp.sugestao (sem isso a IA não conseguia gravar a sugestão).
-- b) O aviso nunca pode impedir a sugestão de ser gravada: qualquer erro no aviso é engolido e registrado em error_logs.
alter table public.ops_notifications drop constraint ops_notifications_kind_check;
alter table public.ops_notifications add constraint ops_notifications_kind_check check (kind = any (array[
  'tarefa.atribuida', 'tarefa.mencao', 'tarefa.comentario', 'tarefa.concluida', 'tarefa.prazo', 'tarefa.atrasada',
  'reuniao.convite', 'reuniao.hoje', 'reuniao.item', 'cliente.am', 'lead.responsavel', 'envio.aprovar', 'cliente.reuniao',
  'whatsapp.caiu', 'whatsapp.voltou', 'whatsapp.sugestao']));

create or replace function private.wa_sugestao_avisar()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  u record;
begin
  begin
    select name into v_name from public.clients where id = new.client_id;
    for u in
      select p.id from public.profiles p
       where p.active and (p.role in ('admin', 'gestor')
          or exists (select 1 from public.ops_client_ops o where o.client_id = new.client_id and o.am_user_id = p.id))
    loop
      perform private.ops_notify(
        u.id, 'whatsapp.sugestao',
        'IA encontrou possível venda em ' || coalesce(v_name, 'um cliente'),
        'Abra as conversas do cliente para conferir e marcar a venda.',
        '/tracking?aba=conversas&cliente=' || new.client_id || '&sugestoes=1',
        'wa.sugestao.' || new.client_id || '.' || new.day);
    end loop;
  exception when others then
    insert into public.error_logs (source, code, technical, context, client_id)
    values ('servidor', 'WA_SUGESTAO_AVISO_FAILED', left(sqlerrm, 500), jsonb_build_object('funcao', 'wa_sugestao_avisar'), new.client_id);
  end;
  return new;
end;
$$;
revoke all on function private.wa_sugestao_avisar() from public, anon, authenticated;
