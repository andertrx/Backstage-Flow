-- Reverte a migração 20261206150000_r8_acoes_so_com_cobertura (Etapa 64, R8): volta a somar as ações de todos os
-- dias disponíveis, sem checar a cobertura. Só use se o Relatório do cliente parar de funcionar por causa dela.
-- (As definições abaixo são as que estavam no banco em 06/12/2026.)

create or replace function public.client_report_accounts(p_client_id uuid, p_from date, p_to date)
returns table (
  ad_account_id uuid, platform_id text, name text, external_id text, currency text,
  cur jsonb, prev jsonb, prev_from date, prev_to date, last_synced_at timestamptz
)
language plpgsql
stable
set search_path to ''
as $function$
#variable_conflict use_column
declare
  v_pfrom date := p_from - (p_to - p_from + 1);
  v_pto date := p_from - 1;
begin
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Período inválido'; end if;
  if p_to - p_from > 400 then raise exception 'Período longo demais (máx. 400 dias)'; end if;

  return query
  with accts as (
    select a.id, a.platform_id, a.name, a.external_id, a.currency
      from public.ad_accounts a
     where a.client_id = p_client_id and a.unlinked_at is null
  ),
  tot as (
    select m.ad_account_id, (m.date >= p_from) as is_cur,
           sum(m.spend_micros)::bigint as spend, sum(m.impressions)::bigint as impressions, sum(m.clicks)::bigint as clicks,
           sum(m.link_clicks)::bigint as link_clicks, count(m.link_clicks) as link_clicks_days,
           sum(m.leads) as leads, count(m.leads) as leads_days, sum(m.messages) as messages, count(m.messages) as messages_days,
           sum(m.conversions) as conversions, sum(m.conversion_value_micros)::bigint as conversion_value,
           sum(m.video_views)::bigint as video_views, count(m.video_views) as video_views_days,
           count(*) as days, max(m.synced_at) as synced,
           private.sum_actions(array_agg(m.raw_actions) filter (where m.raw_actions is not null)) as actions
      from public.metrics_daily m
     where m.level = 'account' and not m.superseded and m.ad_account_id in (select id from accts)
       and m.date between v_pfrom and p_to
     group by 1, 2
  )
  select a.id, a.platform_id, a.name, a.external_id, a.currency,
         case when c.ad_account_id is null then null else jsonb_build_object(
           'spend_micros', c.spend, 'impressions', c.impressions, 'clicks', c.clicks,
           'link_clicks', case when c.link_clicks_days > 0 then c.link_clicks end,
           'leads', case when c.leads_days > 0 then c.leads end,
           'messages', case when c.messages_days > 0 then c.messages end,
           'conversions', c.conversions, 'conversion_value_micros', c.conversion_value,
           'video_views', case when c.video_views_days > 0 then c.video_views end,
           'days', c.days, 'reach', rc.reach, 'frequency', rc.frequency,
           'actions', c.actions) end,
         case when p.ad_account_id is null then null else jsonb_build_object(
           'spend_micros', p.spend, 'impressions', p.impressions, 'clicks', p.clicks,
           'link_clicks', case when p.link_clicks_days > 0 then p.link_clicks end,
           'leads', case when p.leads_days > 0 then p.leads end,
           'messages', case when p.messages_days > 0 then p.messages end,
           'conversions', p.conversions, 'conversion_value_micros', p.conversion_value,
           'video_views', case when p.video_views_days > 0 then p.video_views end,
           'days', p.days, 'reach', rp.reach, 'frequency', rp.frequency,
           'actions', p.actions) end,
         v_pfrom, v_pto, greatest(c.synced, p.synced)
    from accts a
    left join tot c on c.ad_account_id = a.id and c.is_cur
    left join tot p on p.ad_account_id = a.id and not p.is_cur
    left join public.period_reach rc on rc.ad_account_id = a.id and rc.level = 'account' and rc.entity_external_id = a.external_id
                                    and rc.period_start = p_from and rc.period_end = p_to
    left join public.period_reach rp on rp.ad_account_id = a.id and rp.level = 'account' and rp.entity_external_id = a.external_id
                                    and rp.period_start = v_pfrom and rp.period_end = v_pto
   order by coalesce(c.spend, 0) desc, a.platform_id, a.name;
end;
$function$;


create or replace function public.client_report_campaigns(p_client_id uuid, p_from date, p_to date)
returns table (campaign_id uuid, ad_account_id uuid, name text, status public.entity_status, objective text, spend_micros bigint,
               impressions bigint, clicks bigint, link_clicks bigint, leads numeric, messages numeric, conversions numeric,
               conversion_value_micros bigint, actions jsonb)
language sql
stable
set search_path to ''
as $function$
  select c.id, c.ad_account_id, c.name, c.status, c.objective,
         sum(m.spend_micros)::bigint, sum(m.impressions)::bigint, sum(m.clicks)::bigint, sum(m.link_clicks)::bigint,
         sum(m.leads), sum(m.messages), sum(m.conversions), sum(m.conversion_value_micros)::bigint,
         private.sum_actions(array_agg(m.raw_actions) filter (where m.raw_actions is not null))
    from public.metrics_daily m
    join public.campaigns c on c.id = m.campaign_id
    join public.ad_accounts a on a.id = c.ad_account_id
   where a.client_id = p_client_id and a.unlinked_at is null and m.level = 'campaign' and not m.superseded
     and m.date between p_from and p_to and p_to >= p_from and p_to - p_from <= 400
   group by c.id, c.ad_account_id, c.name, c.status, c.objective
  having sum(m.spend_micros) > 0 or sum(m.leads) > 0 or sum(m.messages) > 0 or sum(m.conversions) > 0
   order by sum(m.spend_micros) desc nulls last
   limit 200
$function$;
