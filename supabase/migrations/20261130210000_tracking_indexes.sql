-- Item 3: Índice em tracking_events por container_id + event_name + occurred_at
create index concurrently if not exists tracking_events_container_name_idx
  on public.tracking_events (container_id, event_name, occurred_at desc);

-- Item 4: Índice em tracking_contacts por client_id + stage_id (apenas ativos)
create index concurrently if not exists tracking_contacts_stage_idx
  on public.tracking_contacts (client_id, stage_id)
  where archived_at is null;
