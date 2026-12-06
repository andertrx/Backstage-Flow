/**
 * Gravação da sincronização no banco (chave de serviço: só existe no servidor).
 * Estrutura por "upsert" (mesma conta + mesmo id da plataforma = mesmo registro),
 * métricas pela função ingest_metrics_daily (Etapa 5) e alcance em period_reach.
 */
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { recordError } from "../errorlog.ts";
import { AppError } from "../http.ts";
import type { DailyMetric, PeriodReach } from "../platforms/types.ts";
import { type ExistingRow, planWrites, sameValue, TOUCH_AFTER_MS } from "./diff.ts";
import type { IdMaps, SyncAccount, SyncStore } from "./runner.ts";

const dbError = (error: unknown, message: string) => new AppError(500, "DB_ERROR", message, error);
/** Linhas por página ao ler do banco (o limite do servidor é 1000). */
const PAGE = 1000;

function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** O que o banco já guarda desta conta (só o necessário para comparar). */
async function loadExisting(db: SupabaseClient, table: "campaigns" | "ad_groups" | "ads", accountId: string, fields: string[]): Promise<Map<string, ExistingRow>> {
  const out = new Map<string, ExistingRow>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from(table).select(["id", "external_id", "last_seen_at", ...fields].join(", "))
      .eq("ad_account_id", accountId).order("id").range(from, from + PAGE - 1);
    if (error) throw dbError(error, "Não conseguimos ler a estrutura já guardada.");
    for (const r of (data ?? []) as unknown as ExistingRow[]) out.set(r.external_id, r);
    if (!data || data.length < PAGE) break;
  }
  return out;
}

/**
 * Grava só o que mudou (ver diff.ts) e devolve o id de todas as linhas informadas (as intactas vêm do que já existia).
 * `compare` = campos que contam como mudança; o resto (ex.: miniatura) é renovado junto com a gravação diária.
 */
async function upsertReturningIds(
  db: SupabaseClient,
  table: "campaigns" | "ad_groups" | "ads",
  accountId: string,
  rows: Record<string, unknown>[],
  compare: string[],
): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  const existing = await loadExisting(db, table, accountId, compare);
  const { write } = planWrites(rows, existing, compare, Date.now());
  const writing = new Set(write.map((r) => String(r.external_id)));
  for (const r of rows) {
    const old = existing.get(String(r.external_id));
    if (old && !writing.has(String(r.external_id))) ids.set(String(r.external_id), old.id);
  }
  for (const part of chunks(write, 500)) {
    const { data, error } = await db.from(table).upsert(part, { onConflict: "ad_account_id,external_id" }).select("id, external_id");
    if (error) throw dbError(error, "Não conseguimos gravar a estrutura das campanhas.");
    for (const r of data ?? []) ids.set(r.external_id as string, r.id as string);
  }
  return ids;
}

const CAMPAIGN_FIELDS = ["name", "objective", "status", "raw_status", "effective_status", "budget_micros", "budget_period", "bid_strategy", "start_date", "end_date"];
const AD_GROUP_FIELDS = ["campaign_id", "name", "status", "raw_status", "effective_status", "budget_micros", "budget_period", "optimization_goal"];
const AD_FIELDS = ["ad_group_id", "campaign_id", "name", "status", "raw_status", "effective_status", "creative_type", "review_status", "creative_external_id"];

export function supabaseSyncStore(db: SupabaseClient): SyncStore {
  return {
    async loadToken(connectionId) {
      const { data: connection, error } = await db.from("platform_connections").select("status").eq("id", connectionId).maybeSingle();
      if (error) throw dbError(error, "Não conseguimos carregar a conexão.");
      if (!connection || connection.status === "revogada") throw new AppError(400, "CONNECTION_REVOKED", "A conexão com a plataforma foi desconectada.");
      const { data: token, error: secretError } = await db.rpc("connection_secret_get", { p_connection_id: connectionId });
      if (secretError) throw dbError(secretError, "Não conseguimos ler a credencial da conexão.");
      if (!token) throw new AppError(400, "CONNECTION_WITHOUT_TOKEN", "Esta conexão está sem credencial. Conecte novamente.");
      return token as string;
    },

    async startRun(account, trigger, requestedBy, range) {
      const { data, error } = await db.from("sync_runs").insert({
        ad_account_id: account.id,
        client_id: account.client_id,
        platform_id: account.platform_id,
        trigger,
        requested_by: requestedBy,
        date_from: range.from,
        date_to: range.to,
      }).select("id").single();
      if (error) throw dbError(error, "Não conseguimos registrar a sincronização.");
      return data.id as number;
    },

    async saveFunding(account, fresh, funding) {
      const { error } = await db.from("ad_accounts").update({
        name: fresh.name,
        currency: fresh.currency,
        timezone: fresh.timezone,
        status: fresh.status,
        raw_status: fresh.rawStatus,
        status_reason: fresh.statusReason,
        is_prepay: fresh.isPrepay,
        details_updated_at: new Date().toISOString(),
      }).eq("id", account.id);
      if (error) throw dbError(error, "Não conseguimos atualizar a conta.");
      const { error: snapError } = await db.from("account_snapshots").insert({
        ad_account_id: account.id,
        client_id: account.client_id,
        platform_id: account.platform_id,
        status: fresh.status,
        raw_status: fresh.rawStatus,
        currency: funding.currency ?? fresh.currency,
        amount_spent_micros: funding.amountSpentMicros,
        balance_micros: funding.amountDueMicros,
        spend_cap_micros: funding.spendCapMicros,
        budget_micros: funding.budgetMicros,
        available_micros: funding.availableMicros,
        available_basis: funding.availableBasis,
        budget_end_at: funding.budgetEndAt,
        funding_description: funding.fundingDescription,
        issues: funding.issues,
        payload: funding.raw,
      });
      if (snapError) throw dbError(snapError, "Não conseguimos guardar a fotografia do saldo.");
      return 1;
    },

    async upsertStructure(account, structure) {
      const seen = new Date().toISOString();
      const base = { ad_account_id: account.id, client_id: account.client_id, platform_id: account.platform_id, last_seen_at: seen };
      const campaigns = await upsertReturningIds(db, "campaigns", account.id, structure.campaigns.map((c) => ({
        ...base,
        external_id: c.externalId,
        name: c.name,
        objective: c.objective,
        status: c.status,
        raw_status: c.rawStatus,
        effective_status: c.effectiveStatus,
        budget_micros: c.budgetMicros,
        budget_period: c.budgetPeriod,
        bid_strategy: c.bidStrategy,
        start_date: c.startDate,
        end_date: c.endDate,
      })), CAMPAIGN_FIELDS);
      const groupRows = structure.adGroups.filter((g) => campaigns.has(g.campaignExternalId)).map((g) => ({
        ...base,
        campaign_id: campaigns.get(g.campaignExternalId),
        external_id: g.externalId,
        name: g.name,
        status: g.status,
        raw_status: g.rawStatus,
        effective_status: g.effectiveStatus,
        budget_micros: g.budgetMicros,
        budget_period: g.budgetPeriod,
        optimization_goal: g.optimizationGoal,
      }));
      const adGroups = await upsertReturningIds(db, "ad_groups", account.id, groupRows, AD_GROUP_FIELDS);
      const adRows = structure.ads.filter((a) => adGroups.has(a.adGroupExternalId) && campaigns.has(a.campaignExternalId)).map((a) => ({
        ...base,
        ad_group_id: adGroups.get(a.adGroupExternalId),
        campaign_id: campaigns.get(a.campaignExternalId),
        external_id: a.externalId,
        name: a.name,
        status: a.status,
        raw_status: a.rawStatus,
        effective_status: a.effectiveStatus,
        creative_type: a.creativeType,
        review_status: a.reviewStatus,
        thumbnail_url: a.thumbnailUrl,
        creative_external_id: a.creativeExternalId ?? null,
      }));
      const ads = await upsertReturningIds(db, "ads", account.id, adRows, AD_FIELDS);
      return { count: campaigns.size + adGroups.size + ads.size, ids: { campaigns, adGroups, ads } };
    },

    async ingestMetrics(account, rows: DailyMetric[], ids: IdMaps, currency) {
      const payload = rows.map((m) => ({
        date: m.date,
        ad_account_id: account.id,
        level: m.level,
        entity_external_id: m.entityExternalId,
        campaign_id: m.campaignExternalId ? ids.campaigns.get(m.campaignExternalId) ?? null : null,
        ad_group_id: m.adGroupExternalId ? ids.adGroups.get(m.adGroupExternalId) ?? null : null,
        ad_id: m.adExternalId ? ids.ads.get(m.adExternalId) ?? null : null,
        currency,
        spend_micros: m.spendMicros,
        impressions: m.impressions,
        reach: m.reach,
        clicks: m.clicks,
        link_clicks: m.linkClicks,
        leads: m.leads,
        messages: m.messages,
        conversions: m.conversions,
        conversion_value_micros: m.conversionValueMicros,
        // O detalhe das ações por tipo (JSON bruto) só é lido pelo Relatório do cliente e pelo portal, nos níveis conta e campanha.
        // Auditoria de desempenho (B) parou de gravar em todos os níveis (~60% do histórico) e o relatório ficou sem o resultado principal
        // dos clientes que usam uma ação; R8 volta a gravar só aqui (~3 MB/mês). Anúncio e grupo não são lidos por nenhuma tela.
        raw_actions: m.level === "account" || m.level === "campaign" ? m.rawActions : null,
      }));
      let total = 0;
      for (const part of chunks(payload, 5000)) {
        const { data, error } = await db.rpc("ingest_metrics_daily", { p_rows: part });
        if (error) throw dbError(error, "Não conseguimos gravar as métricas diárias.");
        const r = data as { inserted?: number; updated?: number } | null;
        total += (r?.inserted ?? 0) + (r?.updated ?? 0);
      }
      return total;
    },

    async upsertReach(account, rows: PeriodReach[]) {
      if (!rows.length) return 0;
      // Só grava o que mudou (ver diff.ts): alcance igual ao já guardado não é reescrito; "synced_at" é renovado 1 vez por dia.
      const key = (level: unknown, entity: unknown, from: unknown, to: unknown) => `${level}|${entity}|${from}|${to}`;
      const existing = new Map<string, { reach: unknown; impressions: unknown; frequency: unknown; synced_at: string | null }>();
      const starts = [...new Set(rows.map((r) => r.from))];
      const ends = [...new Set(rows.map((r) => r.to))];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await db.from("period_reach").select("level, entity_external_id, period_start, period_end, reach, impressions, frequency, synced_at")
          .eq("ad_account_id", account.id).in("period_start", starts).in("period_end", ends).order("entity_external_id").range(from, from + PAGE - 1);
        if (error) throw dbError(error, "Não conseguimos ler o alcance já guardado.");
        for (const r of data ?? []) existing.set(key(r.level, r.entity_external_id, r.period_start, r.period_end), r);
        if (!data || data.length < PAGE) break;
      }
      const now = Date.now();
      const write = rows.filter((r) => {
        const old = existing.get(key(r.level, r.entityExternalId, r.from, r.to));
        if (!old) return true;
        const changed = !sameValue(r.reach, old.reach) || !sameValue(r.impressions, old.impressions) || !sameValue(r.frequency, old.frequency);
        const synced = old.synced_at ? Date.parse(old.synced_at) : 0;
        return changed || !Number.isFinite(synced) || now - synced >= TOUCH_AFTER_MS;
      });
      for (const part of chunks(write, 500)) {
        const { error } = await db.from("period_reach").upsert(part.map((r) => ({
          ad_account_id: account.id,
          client_id: account.client_id,
          level: r.level,
          entity_external_id: r.entityExternalId,
          period_start: r.from,
          period_end: r.to,
          reach: r.reach,
          impressions: r.impressions,
          frequency: r.frequency,
          synced_at: new Date().toISOString(),
        })), { onConflict: "ad_account_id,level,entity_external_id,period_start,period_end" });
        if (error) throw dbError(error, "Não conseguimos gravar o alcance.");
      }
      return rows.length;
    },

    async loadBreakdownCoverage(account) {
      const { data, error } = await db.from("breakdown_coverage").select("date_from, date_to, synced_at").eq("ad_account_id", account.id).maybeSingle();
      if (error) throw error;
      return data ? { from: data.date_from, to: data.date_to, syncedAt: data.synced_at } : null;
    },

    async ingestBreakdowns(account, result, range) {
      if (!result.dimensions.length) return 0;
      // Em blocos de até 10 dias; cada bloco substitui só o próprio período.
      let total = 0;
      for (const w of splitDays(range, 10)) {
        const rows = result.rows.filter((r) => r.date >= w.from && r.date <= w.to).map((r) => ({
          date: r.date, dimension: r.dimension, value: r.value, spend_micros: r.spendMicros, impressions: r.impressions, clicks: r.clicks,
          link_clicks: r.linkClicks, leads: r.leads, messages: r.messages, conversions: r.conversions,
          conversion_value_micros: r.conversionValueMicros, actions: r.actions,
        }));
        const { data, error } = await db.rpc("ingest_breakdowns", {
          p_ad_account_id: account.id, p_from: w.from, p_to: w.to, p_dimensions: result.dimensions, p_rows: rows,
        });
        if (error) throw error;
        total += Number(data) || 0;
      }
      return total;
    },

    async finishRun(runId, account: SyncAccount, result, durationMs, nextRunAt) {
      const finishedAt = new Date().toISOString();
      const { error } = await db.from("sync_runs").update({
        status: result.status,
        finished_at: finishedAt,
        duration_ms: durationMs,
        records_updated: result.records,
        details: result.details,
        error_code: result.errorCode ?? null,
        error_message: result.errorMessage ?? null,
      }).eq("id", runId);
      if (error) await recordError({ source: "sincronizacao", code: "SYNC_RUN_UPDATE_FAILED", technical: error, context: { execucao: runId }, adAccountId: account.id, clientId: account.client_id });
      const state: Record<string, unknown> = {
        status: result.status,
        locked_until: null,
        next_run_at: nextRunAt.toISOString(),
        last_error_code: result.errorCode ?? null,
        last_error_message: result.errorMessage ?? null,
      };
      if (result.status === "sucesso") state.last_success_at = finishedAt;
      const { error: stateError } = await db.from("sync_state").update(state).eq("ad_account_id", account.id);
      if (stateError) await recordError({ source: "sincronizacao", code: "SYNC_STATE_UPDATE_FAILED", technical: stateError, adAccountId: account.id, clientId: account.client_id });
    },

    async markCoverage(account, range) {
      const { error } = await db.rpc("sync_mark_coverage", { p_ad_account_id: account.id, p_from: range.from, p_to: range.to });
      if (error) throw dbError(error, "Não conseguimos registrar o período do histórico.");
    },

    async loadIdMaps(account) {
      const load = async (table: "campaigns" | "ad_groups" | "ads") => {
        const ids = new Map<string, string>();
        for (let from = 0; ; from += PAGE) {
          const { data, error } = await db.from(table).select("id, external_id").eq("ad_account_id", account.id).order("id").range(from, from + PAGE - 1);
          if (error) throw dbError(error, "Não conseguimos carregar as campanhas da conta.");
          for (const r of data ?? []) ids.set(r.external_id as string, r.id as string);
          if (!data || data.length < PAGE) break;
        }
        return ids;
      };
      return { campaigns: await load("campaigns"), adGroups: await load("ad_groups"), ads: await load("ads") };
    },

    async finishBackfill(runId, account, result, durationMs, retryAt) {
      const { error } = await db.from("sync_runs").update({
        status: result.status,
        finished_at: new Date().toISOString(),
        duration_ms: durationMs,
        records_updated: result.records,
        details: result.details,
        error_code: result.errorCode ?? null,
        error_message: result.errorMessage ?? null,
      }).eq("id", runId);
      if (error) await recordError({ source: "historico", code: "SYNC_RUN_UPDATE_FAILED", technical: error, context: { execucao: runId }, adAccountId: account.id, clientId: account.client_id });
      const { error: stateError } = await db.from("sync_state").update({
        backfill_locked_until: null,
        backfill_next_at: retryAt ? retryAt.toISOString() : null,
        backfill_error: result.errorMessage ?? null,
      }).eq("ad_account_id", account.id);
      if (stateError) await recordError({ source: "historico", code: "BACKFILL_STATE_UPDATE_FAILED", technical: stateError, adAccountId: account.id, clientId: account.client_id });
    },

    async markConnectionError(connectionId, message) {
      await db.from("platform_connections").update({ status: "erro", last_error: message.slice(0, 500) }).eq("id", connectionId);
    },
  };
}

/** Divide um período em blocos de N dias. */
function splitDays(range: { from: string; to: string }, days: number): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  const day = 86_400_000;
  let start = Date.parse(`${range.from}T00:00:00Z`);
  const end = Date.parse(`${range.to}T00:00:00Z`);
  while (start <= end) {
    const stop = Math.min(start + (days - 1) * day, end);
    out.push({ from: new Date(start).toISOString().slice(0, 10), to: new Date(stop).toISOString().slice(0, 10) });
    start = stop + day;
  }
  return out;
}
