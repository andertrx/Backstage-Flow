-- Fix 1: ON CONFLICT sem constraint na trigger contacts_from_lead
-- O ON CONFLICT DO NOTHING sem especificar constraint não funciona no PostgreSQL.
-- Fix 2: Adicionar 'sistema' ao CHECK de origin em tracking_contacts

drop trigger if exists tracking_leads_contacts on public.tracking_leads;
drop function if exists private.contacts_from_lead() cascade;

create function private.contacts_from_lead()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contact bigint;
  v_click   record;
  v_event   record;
  v_profile uuid;
  v_stage   uuid;
  v_meta    text;
begin
  if new.test then return new; end if;
  select id into v_contact from public.tracking_contacts
   where client_id = new.client_id and lead_id is null
     and (visitor_id = new.first_visitor_id or (new.ph_hash is not null and ph_hash = new.ph_hash))
   order by id limit 1;
  if v_contact is not null then
    update public.tracking_contacts set lead_id = new.id, em_hash = coalesce(em_hash, new.em_hash), ph_hash = coalesce(ph_hash, new.ph_hash)
     where id = v_contact;
    return new;
  end if;
  if exists (select 1 from public.tracking_contacts where client_id = new.client_id and new.ph_hash is not null and ph_hash = new.ph_hash) then
    return new;
  end if;

  select w.id, w.code, w.session_id, w.touchpoint_id, w.fbp, w.fbc into v_click
    from public.tracking_whatsapp_clicks w
   where w.container_id = new.container_id and w.visitor_id = new.first_visitor_id
   order by w.clicked_at desc limit 1;
  select e.custom_data, e.session_id into v_event from public.tracking_events e
   where e.container_id = new.container_id and e.visitor_id = new.first_visitor_id and e.event_name = new.first_event_name
   order by e.occurred_at desc limit 1;
  if v_event.custom_data ? 'resposta' then
    select p.id into v_profile from public.tracking_contact_profiles p
     where p.client_id = new.client_id and p.archived_at is null and lower(p.name) = lower(v_event.custom_data ->> 'resposta');
  end if;
  v_meta := coalesce(nullif(v_event.custom_data ->> 'bf_meta', ''), new.first_event_name);
  select s.id into v_stage from public.tracking_contact_stages s
   where s.client_id = new.client_id and s.archived_at is null and s.kind = 'aberta' order by s.position limit 1;
  if v_stage is null then return new; end if;

  insert into public.tracking_contacts (client_id, container_id, origin, ph_hash, em_hash, visitor_id, session_id, lead_id, wa_click_id,
                                        ref_code, touchpoint_id, fbp, fbc, profile_id, stage_id, meta_sent, created_at, last_change_at)
  values (new.client_id, new.container_id, case when v_click.id is not null then 'whatsapp' else 'site' end, new.ph_hash, new.em_hash,
          new.first_visitor_id, coalesce(v_click.session_id, v_event.session_id, new.first_visitor_id), new.id, v_click.id, v_click.code,
          coalesce(v_click.touchpoint_id, new.first_touch_id), v_click.fbp, v_click.fbc, v_profile, v_stage,
          case when v_meta = 'nao_enviar' then '{}'::text[] else array[v_meta] end, new.first_converted_at, new.first_converted_at)
  on conflict (lead_id) do nothing
  returning id into v_contact;
  if v_contact is not null then
    insert into public.tracking_contact_history (contact_id, client_id, at, kind, stage_id, profile_id, meta_note)
    values (v_contact, new.client_id, new.first_converted_at, 'criado', v_stage, v_profile,
            case when v_meta = 'nao_enviar' then null else 'Chegou pelo ' || (case when v_click.id is not null then 'WhatsApp' else 'site' end)
                 || ' (' || v_meta || ')' end);
  end if;
  return new;
end;
$$;
revoke all on function private.contacts_from_lead() from public, anon, authenticated;
create trigger tracking_leads_contacts after insert on public.tracking_leads
  for each row execute function private.contacts_from_lead();

-- Fix 2: Adicionar 'sistema' ao CHECK constraint de origin
alter table public.tracking_contacts drop constraint if exists tracking_contacts_origin_check;
alter table public.tracking_contacts add constraint tracking_contacts_origin_check check (origin in ('site', 'whatsapp', 'manual', 'sistema'));
