-- Etapa 64, R4 (06/12/2026) — tela Resultados mais rápida: private.ri_rows (linhas da planilha ligadas às campanhas).
-- Mesma regra, mesmo resultado (comparado linha por linha nos 4 clientes com planilha: 0 diferenças). Duas mudanças:
--   1) busca por nome de conjunto/anúncio direta (junção por hash) em vez de percorrer a lista inteira a cada linha;
--   2) nomes normalizados calculados uma vez por linha (MATERIALIZED) em vez de recalculados a cada junção.
-- Medido: 5.527 linhas 636 ms -> 198 ms; 1.060 linhas 539 ms -> 59 ms. Vale para ri_results, ri_daily, ri_records e ri_quality.
-- A versão anterior fica guardada como private.ri_rows_antes_2026_12_06 (comparação e reversão).
-- Reversão: supabase/rollback/voltar_r4_ri_rows_2026_12_06.sql

alter function private.ri_rows(uuid) rename to ri_rows_antes_2026_12_06;

CREATE OR REPLACE FUNCTION private.ri_rows(p_client uuid)
 RETURNS TABLE(source_id uuid, row_number integer, record_key text, contact text, contact_date date, profile_value text, profile text, sheet_campaign text, sheet_adset text, sheet_ad text, campaign_id uuid, ad_group_id uuid, ad_id uuid, match_level text, match_method text, match_issue text, sale_status text, sale_date date, sale_value numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with
  r0 as (
    select s.source_id, src.profile_rules, x.e,
           btrim(coalesce(x.e ->> 'cn', '')) cn0, btrim(coalesce(x.e ->> 'sn', '')) sn0, btrim(coalesce(x.e ->> 'an', '')) an0
    from public.ri_snapshots s
    join public.ri_sources src on src.id = s.source_id
    cross join lateral jsonb_array_elements(s.rows) x(e)
    where s.client_id = p_client
  ),
  -- ID colado na coluna do nome (utm_campaign={{campaign.id}}): vira ID.
  r as (
    select r0.source_id, r0.profile_rules, r0.e,
           coalesce(nullif(r0.e ->> 'cid', ''), case when r0.cn0 ~ '^[0-9]{6,}$' then r0.cn0 end) e_cid,
           coalesce(nullif(r0.e ->> 'sid', ''), case when r0.sn0 ~ '^[0-9]{6,}$' then r0.sn0 end) e_sid,
           coalesce(nullif(r0.e ->> 'aid', ''), case when r0.an0 ~ '^[0-9]{6,}$' then r0.an0 end) e_aid,
           case when r0.cn0 ~ '^[0-9]{6,}$' then null else r0.e ->> 'cn' end e_cn,
           case when r0.sn0 ~ '^[0-9]{6,}$' then null else r0.e ->> 'sn' end e_sn,
           case when r0.an0 ~ '^[0-9]{6,}$' then null else r0.e ->> 'an' end e_an
    from r0
  ),
  camp_names as (
    select private.ri_name(c.name) nn, count(*) n, (array_agg(c.id))[1] id
    from public.campaigns c where c.client_id = p_client group by 1
  ),
  -- Etapa 64 R4: os mesmos agrupamentos de antes, separados para a busca por nome ser direta (hash), não linha a linha.
  -- Conjuntos e anúncios sempre têm campanha/conjunto (colunas NOT NULL), então "só nome", "nome+campanha" e
  -- "nome+conjunto" correspondem exatamente aos grouping sets da versão anterior.
  set_all as (
    select private.ri_name(g.name) nn, count(*) n, (array_agg(g.id))[1] id
    from public.ad_groups g where g.client_id = p_client group by 1
  ),
  set_camp as (
    select private.ri_name(g.name) nn, g.campaign_id, count(*) n, (array_agg(g.id))[1] id
    from public.ad_groups g where g.client_id = p_client group by 1, 2
  ),
  ad_all as (
    select private.ri_name(a.name) nn, count(*) n, (array_agg(a.id))[1] id, (array_agg(a.ad_group_id))[1] g, (array_agg(a.campaign_id))[1] c
    from public.ads a where a.client_id = p_client group by 1
  ),
  ad_camp as (
    select private.ri_name(a.name) nn, a.campaign_id, count(*) n, (array_agg(a.id))[1] id, (array_agg(a.ad_group_id))[1] g, (array_agg(a.campaign_id))[1] c
    from public.ads a where a.client_id = p_client group by 1, 2
  ),
  ad_grp as (
    select private.ri_name(a.name) nn, a.ad_group_id, count(*) n, (array_agg(a.id))[1] id, (array_agg(a.ad_group_id))[1] g, (array_agg(a.campaign_id))[1] c
    from public.ads a where a.client_id = p_client group by 1, 2
  ),
  -- MATERIALIZED: os nomes normalizados são calculados uma vez por linha (antes eram recalculados a cada junção).
  s1 as materialized (
    select r.*,
           r.e_aid aid, r.e_sid sid, r.e_cid cid,
           private.ri_name(r.e_cn) cn, private.ri_name(r.e_sn) sn, private.ri_name(r.e_an) an_,
           ai.id ai_id, ai.ad_group_id ai_g, ai.campaign_id ai_c,
           si.id si_id, si.campaign_id si_c,
           ci.id ci_id
    from r
    left join lateral (select a.id, a.ad_group_id, a.campaign_id from public.ads a
                       where a.client_id = p_client and a.external_id = r.e_aid order by a.last_seen_at desc limit 1) ai on true
    left join lateral (select g.id, g.campaign_id from public.ad_groups g
                       where g.client_id = p_client and g.external_id = r.e_sid order by g.last_seen_at desc limit 1) si on true
    left join lateral (select c.id from public.campaigns c
                       where c.client_id = p_client and c.external_id = r.e_cid order by c.last_seen_at desc limit 1) ci on true
  ),
  s2 as (
    select s1.*,
           coalesce(ai_c, si_c, ci_id, case when cnm.n = 1 then cnm.id end) c2,
           (coalesce(ai_c, si_c, ci_id) is null and cnm.n > 1) c_amb
    from s1 left join camp_names cnm on cnm.nn = s1.cn and s1.cn is not null
  ),
  s3 as (
    select s2.*,
           coalesce(ai_g, si_id, case when (case when s2.c2 is null then sa.n else sc.n end) = 1
                                      then (case when s2.c2 is null then sa.id else sc.id end) end) g3,
           (coalesce(ai_g, si_id) is null and (case when s2.c2 is null then sa.n else sc.n end) > 1) g_amb
    from s2
    left join set_all sa on s2.sn is not null and s2.c2 is null and sa.nn = s2.sn
    left join set_camp sc on s2.sn is not null and s2.c2 is not null and sc.nn = s2.sn and sc.campaign_id = s2.c2
  ),
  s3b as materialized (
    select s3.*, coalesce(s3.c2, (select g.campaign_id from public.ad_groups g where g.id = s3.g3)) c3 from s3
  ),
  s3c as (
    select s3b.*,
           case when s3b.g3 is not null then ag.n when s3b.c3 is not null then ac.n else aa.n end an_n,
           case when s3b.g3 is not null then ag.id when s3b.c3 is not null then ac.id else aa.id end an_id,
           case when s3b.g3 is not null then ag.g when s3b.c3 is not null then ac.g else aa.g end an_g,
           case when s3b.g3 is not null then ag.c when s3b.c3 is not null then ac.c else aa.c end an_c
    from s3b
    left join ad_grp ag on s3b.an_ is not null and s3b.g3 is not null and ag.nn = s3b.an_ and ag.ad_group_id = s3b.g3
    left join ad_camp ac on s3b.an_ is not null and s3b.g3 is null and s3b.c3 is not null and ac.nn = s3b.an_ and ac.campaign_id = s3b.c3
    left join ad_all aa on s3b.an_ is not null and s3b.g3 is null and s3b.c3 is null and aa.nn = s3b.an_
  ),
  s4 as (
    select s3c.*,
           coalesce(ai_id, case when s3c.an_n = 1 then s3c.an_id end) a4,
           (ai_id is null and s3c.an_n > 1) a_amb
    from s3c
  ),
  f as (
    select s4.*,
           coalesce(s4.g3, case when s4.an_n = 1 then s4.an_g end) gf,
           coalesce(s4.c3, case when s4.an_n = 1 then s4.an_c end) cf,
           (s4.aid is not null or s4.sid is not null or s4.cid is not null or s4.cn is not null or s4.sn is not null or s4.an_ is not null) has_origin,
           (s4.ai_id is not null or s4.si_id is not null or s4.ci_id is not null) by_id
    from s4
  )
  select f.source_id,
         (f.e ->> 'n')::integer,
         f.e ->> 'k',
         coalesce(nullif(f.e ->> 'h', ''), f.source_id::text || ':' || (f.e ->> 'k')),
         case when (f.e ->> 'd') ~ '^\d{4}-\d{2}-\d{2}$' then (f.e ->> 'd')::date end,
         nullif(f.e ->> 'p', ''),
         case when (f.profile_rules ->> (f.e ->> 'p')) in ('lojista', 'sacoleiro', 'consumidor_final')
              then f.profile_rules ->> (f.e ->> 'p') else 'nao_identificado' end,
         coalesce(nullif(btrim(f.e ->> 'cn'), ''), nullif(f.e ->> 'cid', '')),
         coalesce(nullif(btrim(f.e ->> 'sn'), ''), nullif(f.e ->> 'sid', '')),
         coalesce(nullif(btrim(f.e ->> 'an'), ''), nullif(f.e ->> 'aid', '')),
         f.cf, f.gf, f.a4,
         case when f.a4 is not null then 'anuncio' when f.gf is not null then 'conjunto' when f.cf is not null then 'campanha' end,
         case when f.a4 is null and f.gf is null and f.cf is null then null when f.by_id then 'id' else 'nome' end,
         case when not f.has_origin then 'sem_origem'
              -- Campanha escrita na planilha que não existe no CRM: "não encontrada", mesmo que o nome do anúncio se repita.
              when f.a4 is null and f.gf is null and f.cf is null and (f.cid is not null or f.cn is not null) and not coalesce(f.c_amb, false) then 'nao_encontrada'
              when f.a4 is null and f.gf is null and f.cf is null and (f.c_amb or f.g_amb or f.a_amb) then 'nome_ambiguo'
              when f.a4 is null and f.gf is null and f.cf is null then 'nao_encontrada'
              when (f.a4 is null and f.an_ is not null and f.a_amb) or (f.gf is null and f.sn is not null and f.g_amb) then 'nome_ambiguo'
         end,
         f.e ->> 'st',
         case when (f.e ->> 'sd') ~ '^\d{4}-\d{2}-\d{2}$' then (f.e ->> 'sd')::date end,
         case when jsonb_typeof(f.e -> 'sv') = 'number' then (f.e ->> 'sv')::numeric end
  from f
$function$;


-- Mesmas permissões da anterior: só o dono do banco executa direto (as telas passam pelas funções públicas que conferem o acesso).
revoke all on function private.ri_rows(uuid) from public, anon, authenticated;
