-- 03/12/2026 — Marcar VENDA sem saber o valor (pedido do Ander, Prata e Pérola).
-- Antes: sem valor só dava para "qualificar" (LeadQualificado), a venda exigia valor e moeda.
-- Agora: p_sem_valor = true registra a venda mesmo assim:
--   * no Contato: venda contada (etapa Venda), valor "não informado" (value_micros nulo, aparece como "—" e não entra em somas);
--   * no Meta: Purchase com valor 0 (o Meta exige um número; 0 conta a compra sem inventar receita), mais o LeadQualificado de sempre;
--   * o histórico diz: "Valor não informado: o Meta recebeu a compra com valor 0."
-- Quem tinha chamado contact_update com 6 argumentos continua igual (p_sem_valor nasce falso).

drop function public.contact_update(bigint, uuid, uuid, numeric, text, text);
drop function private.contact_update_impl(bigint, uuid, uuid, numeric, text, text);

create function private.contact_update_impl(p_id bigint, p_stage uuid, p_profile uuid, p_value numeric, p_currency text, p_order text, p_sem_valor boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  c       public.tracking_contacts;
  v_stage public.tracking_contact_stages;
  v_qual  public.tracking_contact_stages;
  v_prof  public.tracking_contact_profiles;
  v_out   jsonb := '{}'::jsonb;
  v_res   text;
  v_qres  text;
  v_order text;
  v_nova_venda boolean := false;
  v_sem   boolean := coalesce(p_sem_valor, false);
  v_val   numeric;
begin
  select * into c from public.tracking_contacts where id = p_id for update;
  if c.id is null or not private.contacts_can_mark(c.client_id) then
    raise exception 'Contato não encontrado ou sem permissão.' using errcode = '42501';
  end if;
  if c.archived_at is not null then raise exception 'Contato arquivado.' using errcode = '22023'; end if;
  if v_sem and p_value is not null then
    raise exception 'Informe o valor OU marque "sem valor", não os dois.' using errcode = '22023';
  end if;

  if p_profile is not null and p_profile is distinct from c.profile_id then
    select * into v_prof from public.tracking_contact_profiles where id = p_profile and client_id = c.client_id and archived_at is null;
    if v_prof.id is null then raise exception 'Perfil não encontrado.' using errcode = 'P0002'; end if;
    update public.tracking_contacts set profile_id = v_prof.id, last_change_at = now(), last_change_by = (select auth.uid()) where id = c.id;
    v_res := null;
    if v_prof.meta_event is not null and not (v_prof.meta_event = any (c.meta_sent)) then
      v_res := private.contact_send(c, 'Lead', v_prof.meta_event, 'ct.' || c.id || '.perfil.' || v_prof.id, null, null, null);
      if v_res not in ('sem_site', 'cliente_desativado') then
        update public.tracking_contacts set meta_sent = array_append(meta_sent, v_prof.meta_event) where id = c.id;
      end if;
    end if;
    insert into public.tracking_contact_history (contact_id, client_id, by_user, kind, profile_id, meta_event, meta_note)
    values (c.id, c.client_id, (select auth.uid()), 'perfil', v_prof.id,
            case when v_res is not null and v_res not in ('sem_site', 'cliente_desativado') then v_prof.meta_event end,
            case when v_res = 'sem_site' then 'Não enviado ao Meta: cliente sem site no Tracking.'
                 when v_prof.meta_event is not null and v_res is null then 'Já enviado antes ao Meta para esta pessoa.' end);
    v_out := v_out || jsonb_build_object('perfil', v_prof.name, 'perfil_meta', case when v_res is null then null else v_res end);
    select * into c from public.tracking_contacts where id = c.id;
  end if;

  if p_stage is not null then
    v_nova_venda := (p_value is not null or v_sem) and exists (select 1 from public.tracking_contact_stages ss where ss.id = p_stage and ss.client_id = c.client_id and ss.kind = 'ganha');
  end if;
  if p_stage is not null and (p_stage is distinct from c.stage_id or v_nova_venda) then
    select * into v_stage from public.tracking_contact_stages where id = p_stage and client_id = c.client_id and archived_at is null;
    if v_stage.id is null then raise exception 'Etapa não encontrada.' using errcode = 'P0002'; end if;
    v_res := null; v_qres := null;
    if v_stage.kind = 'ganha' then
      if p_currency is null or p_currency !~ '^[A-Z]{3}$' then
        raise exception 'Informe o valor e a moeda da venda.' using errcode = '22023';
      end if;
      if not v_sem and (p_value is null or p_value < 0) then
        raise exception 'Informe o valor e a moeda da venda.' using errcode = '22023';
      end if;
      v_val := case when v_sem then 0 else p_value end; -- o Meta exige um número: sem valor vai 0
      if p_order is not null and p_order !~ '^[A-Za-z0-9_.:/#-]{1,100}$' then raise exception 'Nº do pedido inválido.' using errcode = '22023'; end if;
      v_order := coalesce(p_order, 'ct' || c.id || '-' || (c.sales + 1));
      if exists (select 1 from public.tracking_contact_history h where h.client_id = c.client_id and h.kind = 'venda' and h.order_id = v_order) then
        raise exception 'Já existe uma venda com este nº de pedido.' using errcode = '23505';
      end if;
      if exists (select 1 from public.tracking_capi_queue q where q.client_id = c.client_id and q.event_name = 'Purchase' and q.custom_data ->> 'order_id' = v_order) then
        raise exception 'Este nº de pedido já foi enviado ao Meta (marcado em outra tela). Use outro nº.' using errcode = '23505';
      end if;
      v_qual := private.contact_qualified_stage(c.client_id);
      if v_qual.id is not null then v_qres := private.contact_send_stage_event(c, v_qual); end if;
      v_res := private.contact_send(c, 'Purchase', v_stage.meta_event, 'ct.' || c.id || '.venda.' || v_order, v_val, p_currency, v_order);
      update public.tracking_contacts set sales = sales + 1 where id = c.id;
      insert into public.tracking_contact_history (contact_id, client_id, by_user, kind, stage_id, value_micros, currency, order_id, meta_event, meta_note)
      values (c.id, c.client_id, (select auth.uid()), 'venda', v_stage.id,
              case when v_sem then null else round(p_value * 1000000)::bigint end, p_currency, v_order,
              case when v_res not in ('sem_site', 'cliente_desativado') then v_stage.meta_event end,
              nullif(
                case when v_res = 'sem_site' then 'Venda registrada; não enviada ao Meta: cliente sem site no Tracking.'
                     when v_stage.meta_event is null then 'Venda registrada; esta etapa não envia ao Meta.' else '' end
                || case when v_sem then (case when v_res = 'sem_site' or v_stage.meta_event is null then ' ' else '' end)
                                        || 'Valor não informado' || case when v_res = 'sem_site' or v_stage.meta_event is null then '.'
                                                                         else ': o Meta recebeu a compra com valor 0.' end
                        else '' end
                || case when v_qres is not null and v_qres not in ('sem_site', 'cliente_desativado') then ' Também enviou "' || v_qual.meta_event || '" (lead qualificado).' else '' end,
              ''));
    else
      v_res := private.contact_send_stage_event(c, v_stage);
      insert into public.tracking_contact_history (contact_id, client_id, by_user, kind, stage_id, meta_event, meta_note)
      values (c.id, c.client_id, (select auth.uid()), 'etapa', v_stage.id,
              case when v_res is not null and v_res not in ('sem_site', 'cliente_desativado') then v_stage.meta_event end,
              case when v_res = 'sem_site' then 'Não enviado ao Meta: cliente sem site no Tracking.'
                   when v_stage.meta_event is not null and v_res is null then 'Já enviado antes ao Meta para esta pessoa.' end);
    end if;
    update public.tracking_contacts set stage_id = v_stage.id, last_change_at = now(), last_change_by = (select auth.uid()) where id = c.id;
    v_out := v_out || jsonb_build_object('etapa', v_stage.name, 'venda_meta', v_res, 'qualificado_meta', v_qres);
  end if;
  return v_out || jsonb_build_object('pixel_ok', private.client_has_pixel(c.client_id));
end;
$function$;
revoke all on function private.contact_update_impl(bigint, uuid, uuid, numeric, text, text, boolean) from public, anon;
grant execute on function private.contact_update_impl(bigint, uuid, uuid, numeric, text, text, boolean) to authenticated;

create function public.contact_update(p_id bigint, p_stage uuid default null, p_profile uuid default null, p_value numeric default null,
                                      p_currency text default null, p_order text default null, p_sem_valor boolean default false)
returns jsonb
language sql set search_path = '' as $$ select private.contact_update_impl(p_id, p_stage, p_profile, p_value, p_currency, p_order, p_sem_valor) $$;
revoke all on function public.contact_update(bigint, uuid, uuid, numeric, text, text, boolean) from public, anon;
grant execute on function public.contact_update(bigint, uuid, uuid, numeric, text, text, boolean) to authenticated, service_role;
