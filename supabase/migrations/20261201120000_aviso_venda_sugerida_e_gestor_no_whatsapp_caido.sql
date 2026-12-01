-- 01/12/2026 (pedido do Ander):
-- 1) Toda vez que a IA grava uma possível venda (tracking_wa_suggestions), o sino avisa administrador, gestor e o
--    Account Manager do cliente: "IA encontrou possível venda em <cliente>". Um aviso por cliente por dia (dedupe),
--    sem nome nem telefone de quem conversou. Tipo novo: whatsapp.sugestao (pode ser silenciado nas preferências).
-- 2) O aviso entra no grupo de alertas do WhatsApp (tipo "n:whatsapp.sugestao", ligado na configuração).
-- 3) "WhatsApp do cliente caiu/voltou" passa a avisar também os gestores (antes: administrador e AM).
-- As funções existentes são alteradas trocando só o trecho necessário (o banco lê a versão em vigor e confere
-- que o trecho existe; se não existir, a migração para sem mudar nada).

-- 1) Aviso no sino quando a IA sugere uma venda
create or replace function private.wa_sugestao_avisar()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  u record;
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
  return new;
end;
$$;
revoke all on function private.wa_sugestao_avisar() from public, anon, authenticated;
drop trigger if exists tracking_wa_suggestions_avisar on public.tracking_wa_suggestions;
create trigger tracking_wa_suggestions_avisar after insert on public.tracking_wa_suggestions
  for each row execute function private.wa_sugestao_avisar();

-- Troca um trecho de uma função em vigor (por expressão regular). Para se o trecho não existir.
create or replace function private.tmp_patch_fn(p_fn regprocedure, p_pattern text, p_replace text, p_marker text)
returns void language plpgsql set search_path = '' as $$
declare d text := pg_get_functiondef(p_fn);
begin
  if position(p_marker in d) > 0 then return; end if; -- já aplicado
  if d !~ p_pattern then raise exception 'Trecho não encontrado em %: %', p_fn, p_pattern; end if;
  execute regexp_replace(d, p_pattern, p_replace, 'g');
end $$;

-- 3) WhatsApp do cliente caiu/voltou: gestores também recebem
select private.tmp_patch_fn('private.wa_client_health_apply_impl(uuid,text)'::regprocedure,
  $p$p\.role\s*=\s*'admin'\s+or\s+exists$p$, $r$p.role in ('admin', 'gestor') or exists$r$, $m$p.role in ('admin', 'gestor')$m$);

-- 2) Grupo de alertas do WhatsApp: tipo novo aceito, com ícone, e ligado
select private.tmp_patch_fn('private.wa_avisos_config_save_impl(boolean,text,text,text[],integer,integer,integer)'::regprocedure,
  $p$'n:lead\.responsavel'\]$p$, $r$'n:lead.responsavel','n:whatsapp.sugestao']$r$, $m$n:whatsapp.sugestao$m$);
select private.tmp_patch_fn('private.wa_avisos_gerar()'::regprocedure,
  $p$when 'lead\.responsavel' then '👤 '$p$, $r$when 'lead.responsavel' then '👤 ' when 'whatsapp.sugestao' then '💰 '$r$, $m$whatsapp.sugestao$m$);
update public.wa_avisos_config set tipos = array_append(tipos, 'n:whatsapp.sugestao') where not ('n:whatsapp.sugestao' = any (tipos));

-- Preferências do sino: dá para silenciar o tipo novo
select private.tmp_patch_fn('private.ops_notification_prefs_save_impl(text[])'::regprocedure,
  $p$'cliente\.reuniao'\]$p$, $r$'cliente.reuniao', 'whatsapp.sugestao']$r$, $m$whatsapp.sugestao$m$);

drop function private.tmp_patch_fn(regprocedure, text, text, text);
