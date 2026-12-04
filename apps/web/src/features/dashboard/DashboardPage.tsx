import { can, computeKpis, DEFAULT_TIMEZONE, KPI_DEFINITIONS, type MetricTotals } from "@backstage/shared";
import { ArrowLeftRight, CircleDollarSign, Eye, History, type LucideIcon, MessageCircle, MousePointerClick, Percent, Presentation, Receipt, Target, TrendingUp, Users, Wallet } from "lucide-react";
import { useMemo } from "react";
import { Link, useLocation } from "react-router";
import { Alert } from "@/components/ui/alert.tsx";
import { useAuth } from "@/features/auth/AuthProvider.tsx";
import { useAccountBalances } from "@/features/balance/api.ts";
import { BalanceSection } from "@/features/balance/BalanceSection.tsx";
import { summarizeBalances } from "@/features/balance/summary.ts";
import { useActiveClients } from "@/features/clients/api.ts";
import { errorMessage } from "@/lib/errors.ts";
import { useDashboardSummary } from "./api.ts";
import { ChartsSection } from "./ChartsSection.tsx";
import { SaldosAcabando } from "@/features/balance/SaldosAcabando.tsx";
import { UltimoContatoCard } from "@/features/client-contact/UltimoContato.tsx";
import { CurrencyTabs } from "./CurrencyTabs.tsx";
import { resolveFilterPeriod } from "./filters.ts";
import { FiltersBar } from "./FiltersBar.tsx";
import { BalanceCard, KpiCard } from "./KpiCard.tsx";
import { missingReason, pickCurrency } from "./summary.ts";
import { useDashboardFilters } from "./useDashboardFilters.ts";
import { DataFreshness } from "@/features/sync/DataFreshness.tsx";
import { OpsShortcut } from "@/features/operations/OpsShortcut.tsx";
import { MonitorShortcut } from "@/features/monitoring/overview.tsx";

/** Ícone de cada indicador (só aparência) e a ordem de entrada dos cartões. */
const KPI_ICONS: Record<string, LucideIcon> = {
  spend: CircleDollarSign, leads: Users, messages: MessageCircle, conversions: Target, cpl: Receipt, cpc: MousePointerClick, cpm: Eye, ctr: Percent, roas: TrendingUp,
};
const KPI_ORDER = ["spend", "balance", "leads", "messages", "conversions", "cpl", "cpc", "cpm", "ctr", "roas"];

const EMPTY: MetricTotals = { spend_micros: null, impressions: null, clicks: null, leads: null, messages: null, conversions: null, conversion_value_micros: null };

export function DashboardPage() {
  const { profile } = useAuth();
  const firstName = profile?.full_name.split(" ")[0] || "";
  const { filters, setFilters, clear } = useDashboardFilters();
  const { search } = useLocation();
  const { data: clients = [] } = useActiveClients();

  // As datas seguem o fuso do cliente escolhido (ou o de Brasília).
  const timezone = clients.find((c) => c.id === filters.clientId)?.timezone ?? DEFAULT_TIMEZONE;
  const period = useMemo(() => resolveFilterPeriod(filters, timezone), [filters, timezone]);
  const { data, isLoading, error } = useDashboardSummary(period.current, period.previous, filters);
  // O Histórico abre com o mesmo cliente, plataforma e conta do Dashboard.
  const clientParam = (() => {
    const p = new URLSearchParams();
    if (filters.clientId) p.set("cliente", filters.clientId);
    if (filters.platform) p.set("plataforma", filters.platform);
    if (filters.accountId) p.set("conta", filters.accountId);
    const q = p.toString();
    return q ? `?${q}` : "";
  })();

  const currencies = data?.current.map((r) => r.currency) ?? [];
  const currency = pickCurrency(currencies, filters.currency);
  const row = data?.current.find((r) => r.currency === currency);
  const previousRow = data?.previous.find((r) => r.currency === currency);
  const totals = row ?? EMPTY;
  const kpis = computeKpis(totals);
  const previousKpis = previousRow ? computeKpis(previousRow) : null;
  const hasData = Boolean(row);

  const balanceFilters = { clientId: filters.clientId, platform: filters.platform, accountId: filters.accountId };
  const balances = useAccountBalances(balanceFilters);
  const balanceTotals = summarizeBalances(balances.data ?? [], currency ?? filters.currency);

  const card = (key: (typeof KPI_DEFINITIONS)[number]["key"]) => {
    const definition = KPI_DEFINITIONS.find((d) => d.key === key)!;
    return (
      <KpiCard
        key={key}
        definition={definition}
        value={hasData ? kpis[key] : null}
        previous={previousKpis?.[key] ?? null}
        currency={currency ?? "BRL"}
        missing={hasData ? missingReason(key, totals) : "Sem dados no período."}
        loading={isLoading}
        icon={KPI_ICONS[key]}
        hero={key === "spend"}
        index={KPI_ORDER.indexOf(key)}
        className={key === "spend" ? "col-span-2" : undefined}
      />
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950">Olá{firstName && `, ${firstName}`}!</h1>
        <p className="mt-1 text-sm text-slate-500">Resumo geral de desempenho das contas de anúncio.</p>
      </div>
      {/* Etapa 36.7: atalho da Central (só para quem está nela; mesma consulta do sino). */}
      <OpsShortcut />
      {/* Etapa 59: clientes com saldo acabando (precisam de cobrança) + pop-up nos horários da agência. */}
      <SaldosAcabando />
      {/* Etapa 37.6: alertas de desempenho abertos (respeita o cliente e a plataforma escolhidos). */}
      <MonitorShortcut clientId={filters.clientId} platform={filters.platform} />
      {/* Etapa 56: último contato com o cliente pelos grupos de WhatsApp (verde/amarelo/vermelho). */}
      <UltimoContatoCard clientId={filters.clientId} />

      <FiltersBar filters={filters} period={period} clients={clients} onChange={setFilters} onClear={clear} />
      <DataFreshness clientId={filters.clientId} platform={filters.platform} accountId={filters.accountId} />

      {error && <Alert tone="error">{errorMessage(error)}</Alert>}

      <CurrencyTabs currencies={currencies} value={currency} onChange={(c) => setFilters({ currency: c })} />

      {!isLoading && !error && !hasData && (
        <Alert tone="info">
          Nenhum dado de desempenho neste período com os filtros escolhidos. Os números aparecem depois que a
          sincronização buscar os dados no Meta Ads e no Google Ads.
        </Alert>
      )}

      <section aria-labelledby="resumo-geral" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="resumo-geral" className="text-sm font-semibold uppercase tracking-wide text-slate-500">Resumo geral</h2>
            <Link to={`/executivo${search}`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
              <Presentation className="size-3.5" aria-hidden /> Visão executiva
            </Link>
            <Link to={`/comparar${search}`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
              <ArrowLeftRight className="size-3.5" aria-hidden /> Comparar períodos
            </Link>
            {can(profile?.role, "internal.view") && (
              <Link to={`/historico${clientParam}`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
                <History className="size-3.5" aria-hidden /> Histórico por mês
              </Link>
            )}
          </div>
          {row && (
            <p className="text-xs text-slate-500">
              {row.accounts} {row.accounts === 1 ? "conta" : "contas"}
              {row.source_level === "campaign" && ` · ${row.campaigns} ${row.campaigns === 1 ? "campanha" : "campanhas"} (soma das campanhas filtradas)`}
              {row.last_synced_at && ` · atualizado em ${new Date(row.last_synced_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`}
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {card("spend")}
          <BalanceCard totals={balanceTotals} loading={balances.isLoading} icon={Wallet} index={KPI_ORDER.indexOf("balance")} />
          {card("leads")}
          {card("messages")}
          {card("conversions")}
          {card("cpl")}
          {card("cpc")}
          {card("cpm")}
          {card("ctr")}
          {card("roas")}
        </div>
      </section>

      <ChartsSection range={period.current} filters={filters} currency={currency} />

      <BalanceSection filters={balanceFilters} />
    </div>
  );
}
