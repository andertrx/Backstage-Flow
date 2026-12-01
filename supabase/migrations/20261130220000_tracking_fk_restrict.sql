-- Item 5: Garantir que nenhum tracking_x referencia clients (ou tracking_ancestors)
-- com DELETE default. O RESTRICT já é o comportamento padrão do PostgreSQL,
-- mas explicitá-lo protege contra mudanças futuras no cluster.

-- tracking_containers → clients
alter table public.tracking_containers
  drop constraint tracking_containers_client_id_fkey,
  add constraint tracking_containers_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete restrict;

-- tracking_containers → auth.users (já tem set null, mantém)
-- tracking_visitors → tracking_containers
alter table public.tracking_visitors
  drop constraint tracking_visitors_container_id_fkey,
  add constraint tracking_visitors_container_id_fkey
    foreign key (container_id) references public.tracking_containers (id) on delete restrict;

-- tracking_visitors → clients
alter table public.tracking_visitors
  drop constraint tracking_visitors_client_id_fkey,
  add constraint tracking_visitors_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete restrict;

-- tracking_touchpoints → tracking_containers
alter table public.tracking_touchpoints
  drop constraint tracking_touchpoints_container_id_fkey,
  add constraint tracking_touchpoints_container_id_fkey
    foreign key (container_id) references public.tracking_containers (id) on delete restrict;

-- tracking_touchpoints → clients
alter table public.tracking_touchpoints
  drop constraint tracking_touchpoints_client_id_fkey,
  add constraint tracking_touchpoints_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete restrict;

-- tracking_touchpoints → tracking_visitors
alter table public.tracking_touchpoints
  drop constraint tracking_touchpoints_container_id_visitor_id_fkey,
  add constraint tracking_touchpoints_container_id_visitor_id_fkey
    foreign key (container_id, visitor_id) references public.tracking_visitors (container_id, visitor_id) on delete restrict;

-- tracking_sessions → tracking_containers
alter table public.tracking_sessions
  drop constraint tracking_sessions_container_id_fkey,
  add constraint tracking_sessions_container_id_fkey
    foreign key (container_id) references public.tracking_containers (id) on delete restrict;

-- tracking_sessions → clients
alter table public.tracking_sessions
  drop constraint tracking_sessions_client_id_fkey,
  add constraint tracking_sessions_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete restrict;

-- tracking_sessions → tracking_visitors
alter table public.tracking_sessions
  drop constraint tracking_sessions_container_id_visitor_id_fkey,
  add constraint tracking_sessions_container_id_visitor_id_fkey
    foreign key (container_id, visitor_id) references public.tracking_visitors (container_id, visitor_id) on delete restrict;

-- tracking_events → tracking_containers (FK adicionada via ALTER TABLE na migration de fundação)
alter table public.tracking_events
  drop constraint tracking_events_container_id_fkey if exists,
  add constraint tracking_events_container_id_fkey
    foreign key (container_id) references public.tracking_containers (id) on delete restrict;

-- tracking_events → clients (FK adicionada via ALTER TABLE na migration de fundação)
alter table public.tracking_events
  drop constraint tracking_events_client_id_fkey if exists,
  add constraint tracking_events_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete restrict;

-- tracking_leads → tracking_containers
alter table public.tracking_leads
  drop constraint tracking_leads_container_id_fkey,
  add constraint tracking_leads_container_id_fkey
    foreign key (container_id) references public.tracking_containers (id) on delete restrict;

-- tracking_leads → clients
alter table public.tracking_leads
  drop constraint tracking_leads_client_id_fkey,
  add constraint tracking_leads_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete restrict;

-- tracking_leads → tracking_touchpoints (first_touch)
alter table public.tracking_leads
  drop constraint tracking_leads_first_touch_id_fkey,
  add constraint tracking_leads_first_touch_id_fkey
    foreign key (first_touch_id) references public.tracking_touchpoints (id) on delete restrict;

-- tracking_leads → tracking_touchpoints (last_touch)
alter table public.tracking_leads
  drop constraint tracking_leads_last_touch_id_fkey,
  add constraint tracking_leads_last_touch_id_fkey
    foreign key (last_touch_id) references public.tracking_touchpoints (id) on delete restrict;

-- tracking_leads → tracking_leads (self-ref: first_visitor_id) — RESTRICT evita órfãos
alter table public.tracking_leads
  drop constraint tracking_leads_visitor_id_fkey if exists,
  add constraint tracking_leads_visitor_id_fkey
    foreign key (first_visitor_id) references public.tracking_visitors (container_id, visitor_id) on delete restrict;

-- tracking_contact_profiles → clients
alter table public.tracking_contact_profiles
  drop constraint tracking_contact_profiles_client_id_fkey,
  add constraint tracking_contact_profiles_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete restrict;

-- tracking_contact_stages → clients
alter table public.tracking_contact_stages
  drop constraint tracking_contact_stages_client_id_fkey,
  add constraint tracking_contact_stages_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete restrict;

-- tracking_contacts → clients
alter table public.tracking_contacts
  drop constraint tracking_contacts_client_id_fkey,
  add constraint tracking_contacts_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete restrict;

-- tracking_contacts → tracking_containers
alter table public.tracking_contacts
  drop constraint tracking_contacts_container_id_fkey,
  add constraint tracking_contacts_container_id_fkey
    foreign key (container_id) references public.tracking_containers (id) on delete restrict;

-- tracking_contacts → tracking_leads
alter table public.tracking_contacts
  drop constraint tracking_contacts_lead_id_fkey,
  add constraint tracking_contacts_lead_id_fkey
    foreign key (lead_id) references public.tracking_leads (id) on delete restrict;

-- tracking_contacts → tracking_whatsapp_clicks
alter table public.tracking_contacts
  drop constraint tracking_contacts_wa_click_id_fkey,
  add constraint tracking_contacts_wa_click_id_fkey
    foreign key (wa_click_id) references public.tracking_whatsapp_clicks (id) on delete restrict;

-- tracking_contacts → tracking_touchpoints
alter table public.tracking_contacts
  drop constraint tracking_contacts_touchpoint_id_fkey,
  add constraint tracking_contacts_touchpoint_id_fkey
    foreign key (touchpoint_id) references public.tracking_touchpoints (id) on delete restrict;

-- tracking_contacts → tracking_contact_profiles
alter table public.tracking_contacts
  drop constraint tracking_contacts_profile_id_fkey,
  add constraint tracking_contacts_profile_id_fkey
    foreign key (profile_id) references public.tracking_contact_profiles (id) on delete restrict;

-- tracking_contacts → tracking_contact_stages
alter table public.tracking_contacts
  drop constraint tracking_contacts_stage_id_fkey,
  add constraint tracking_contacts_stage_id_fkey
    foreign key (stage_id) references public.tracking_contact_stages (id) on delete restrict;

-- tracking_contact_history → tracking_contacts
alter table public.tracking_contact_history
  drop constraint tracking_contact_history_contact_id_fkey,
  add constraint tracking_contact_history_contact_id_fkey
    foreign key (contact_id) references public.tracking_contacts (id) on delete restrict;

-- tracking_contact_history → clients
alter table public.tracking_contact_history
  drop constraint tracking_contact_history_client_id_fkey,
  add constraint tracking_contact_history_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete restrict;

-- tracking_contact_history → tracking_contact_stages
alter table public.tracking_contact_history
  drop constraint tracking_contact_history_stage_id_fkey,
  add constraint tracking_contact_history_stage_id_fkey
    foreign key (stage_id) references public.tracking_contact_stages (id) on delete restrict;

-- tracking_contact_history → tracking_contact_profiles
alter table public.tracking_contact_history
  drop constraint tracking_contact_history_profile_id_fkey,
  add constraint tracking_contact_history_profile_id_fkey
    foreign key (profile_id) references public.tracking_contact_profiles (id) on delete restrict;

-- tracking_whatsapp_clicks → tracking_containers
alter table public.tracking_whatsapp_clicks
  drop constraint tracking_whatsapp_clicks_container_id_fkey,
  add constraint tracking_whatsapp_clicks_container_id_fkey
    foreign key (container_id) references public.tracking_containers (id) on delete restrict;

-- tracking_whatsapp_clicks → tracking_visitors
alter table public.tracking_whatsapp_clicks
  drop constraint tracking_whatsapp_clicks_container_id_visitor_id_fkey,
  add constraint tracking_whatsapp_clicks_container_id_visitor_id_fkey
    foreign key (container_id, visitor_id) references public.tracking_visitors (container_id, visitor_id) on delete restrict;

-- tracking_whatsapp_clicks → tracking_touchpoints
alter table public.tracking_whatsapp_clicks
  drop constraint tracking_whatsapp_clicks_touchpoint_id_fkey,
  add constraint tracking_whatsapp_clicks_touchpoint_id_fkey
    foreign key (touchpoint_id) references public.tracking_touchpoints (id) on delete restrict;

-- tracking_whatsapp_conversations → tracking_whatsapp_connections
alter table public.tracking_whatsapp_conversations
  drop constraint tracking_whatsapp_conversations_connection_id_fkey,
  add constraint tracking_whatsapp_conversations_connection_id_fkey
    foreign key (connection_id) references public.tracking_whatsapp_connections (id) on delete restrict;

-- tracking_whatsapp_conversations → tracking_containers
alter table public.tracking_whatsapp_conversations
  drop constraint tracking_whatsapp_conversations_container_id_fkey,
  add constraint tracking_whatsapp_conversations_container_id_fkey
    foreign key (container_id) references public.tracking_containers (id) on delete restrict;

-- tracking_whatsapp_conversations → tracking_touchpoints
alter table public.tracking_whatsapp_conversations
  drop constraint tracking_whatsapp_conversations_touchpoint_id_fkey,
  add constraint tracking_whatsapp_conversations_touchpoint_id_fkey
    foreign key (touchpoint_id) references public.tracking_touchpoints (id) on delete restrict;

-- tracking_whatsapp_conversations → tracking_leads
alter table public.tracking_whatsapp_conversations
  drop constraint tracking_whatsapp_conversations_lead_id_fkey,
  add constraint tracking_whatsapp_conversations_lead_id_fkey
    foreign key (lead_id) references public.tracking_leads (id) on delete restrict;

-- tracking_whatsapp_conversations → tracking_whatsapp_clicks
alter table public.tracking_whatsapp_conversations
  drop constraint tracking_whatsapp_conversations_click_code_fkey,
  add constraint tracking_whatsapp_conversations_click_code_fkey
    foreign key (click_code) references public.tracking_whatsapp_clicks (code) on delete restrict;

-- tracking_wa_messages → tracking_whatsapp_connections
alter table public.tracking_wa_messages
  drop constraint tracking_wa_messages_connection_id_fkey,
  add constraint tracking_wa_messages_connection_id_fkey
    foreign key (connection_id) references public.tracking_whatsapp_connections (id) on delete restrict;

-- tracking_wa_messages → tracking_contacts
alter table public.tracking_wa_messages
  drop constraint tracking_wa_messages_contact_id_fkey,
  add constraint tracking_wa_messages_contact_id_fkey
    foreign key (contact_id) references public.tracking_contacts (id) on delete restrict;

-- tracking_wa_triggers → clients
alter table public.tracking_wa_triggers
  drop constraint tracking_wa_triggers_client_id_fkey,
  add constraint tracking_wa_triggers_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete restrict;

-- tracking_wa_triggers → tracking_contact_stages
alter table public.tracking_wa_triggers
  drop constraint tracking_wa_triggers_stage_id_fkey,
  add constraint tracking_wa_triggers_stage_id_fkey
    foreign key (stage_id) references public.tracking_contact_stages (id) on delete restrict;

-- tracking_wa_triggers → tracking_contact_profiles
alter table public.tracking_wa_triggers
  drop constraint tracking_wa_triggers_profile_id_fkey,
  add constraint tracking_wa_triggers_profile_id_fkey
    foreign key (profile_id) references public.tracking_contact_profiles (id) on delete restrict;

-- tracking_capi_queue → tracking_destinations
alter table public.tracking_capi_queue
  drop constraint tracking_capi_queue_destination_id_fkey,
  add constraint tracking_capi_queue_destination_id_fkey
    foreign key (destination_id) references public.tracking_destinations (id) on delete restrict;

-- tracking_capi_queue → tracking_containers
alter table public.tracking_capi_queue
  drop constraint tracking_capi_queue_container_id_fkey,
  add constraint tracking_capi_queue_container_id_fkey
    foreign key (container_id) references public.tracking_containers (id) on delete restrict;

-- tracking_capi_queue → tracking_leads
alter table public.tracking_capi_queue
  drop constraint tracking_capi_queue_lead_id_fkey,
  add constraint tracking_capi_queue_lead_id_fkey
    foreign key (lead_id) references public.tracking_leads (id) on delete restrict;

-- tracking_sales_webhooks → clients
alter table public.tracking_sales_webhooks
  drop constraint tracking_sales_webhooks_client_id_fkey,
  add constraint tracking_sales_webhooks_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete restrict;

-- tracking_regras → tracking_containers
alter table public.tracking_regras
  drop constraint tracking_regras_container_id_fkey,
  add constraint tracking_regras_container_id_fkey
    foreign key (container_id) references public.tracking_containers (id) on delete restrict;

-- tracking_regras → clients
alter table public.tracking_regras
  drop constraint tracking_regras_client_id_fkey,
  add constraint tracking_regras_client_id_fkey
    foreign key (client_id) references public.clients (id) on delete restrict;
