import { OPS_LEAD_KIND_LABELS, OPS_PRIORITIES, OPS_PRIORITY_LABELS, opsCan, opsSumByCurrency, opsToday } from "@backstage/shared";
import { CalendarClock, Handshake, PhoneCall, Plus, Rocket, Search, Settings, Trophy, Workflow } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Input, Select } from "@/components/ui/field.tsx";
import { cn } from "@/lib/cn.ts";
import { errorMessage } from "@/lib/errors.ts";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format.ts";
import { useDebouncedValue } from "@/lib/useDebouncedValue.ts";
import { usePersistentState } from "@/lib/usePersistentState.ts";
import { useSearchParamsUpdater } from "@/lib/useSearchParamsUpdater.ts";
import { useMyOpsPermissions } from "../api.ts";
import { LeadStagesSettings, LossReasonsSettings } from "./CommercialSettings.tsx";
import { SavedViews } from "../tarefas/SavedViews.tsx";
import { type OpsLeadCard, useLeadBoard, useLeadStages, useLossReasons, useMoveLead } from "./commercialApi.ts";
import { DndBoard } from "../tarefas/KanbanBoard.tsx";
import { LeadDrawer, LeadFormModal, LossModal } from "./Leads.tsx";
import { OpsModuleHeader } from "../OpsHeader.tsx";
import { RequireOps } from "../OpsLayout.tsx";
import { Avatar, PriorityBadge } from "../tarefas/TaskBits.tsx";
import { type TaskView, ViewToggle } from "../tarefas/TasksPage.tsx";
import { useTasksContext } from "../tarefas/tasksContext.tsx";
import { ListSkeleton } from "@/components/ui/skeleton.tsx";

const totalsText = (items: OpsLeadCard[]) =>
  Object.entries(opsSumByCurrency(items)).map(([cur, v]) => formatMoney(v, cur)).join(" · ");

function LeadCard({ l, onOpen, onRelease }: { l: OpsLeadCard; onOpen: () => void; onRelease?: () => void }) {
  return (
    <div className="space-y-2">
    <button type="button" onClick={onOpen} data-testid="ops-lead-card"
      className="block w-full space-y-2 rounded-xl bg-white p-3.5 text-left shadow-card ring-1 ring-slate-200/80 transition duration-150 hover:shadow-elevated hover:ring-brand-300 focus-visible:outline-2 focus-visible:outline-brand-600">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-400">#{l.number}</span>
        <PriorityBadge priority={l.priority} />
      </div>
      <p className="break-words text-base font-bold leading-tight text-slate-950">{l.company_name}</p>
      <p className="truncate text-xs text-slate-500">{[l.segment, l.origin].filter(Boolean).join(" · ") || "—"}</p>
      {l.potential_value != null && <p className="text-xs font-semibold text-emerald-700">{formatMoney(Number(l.potential_value), l.currency)}</p>}
      {l.loss_reason && <p className="text-xs text-red-700">Motivo: {l.loss_reason}</p>}
      {l.client_id && <p className="text-xs font-semibold text-emerald-700">Virou cliente</p>}
      <div className="space-y-0.5 border-t border-slate-100 pt-2" data-testid="ops-lead-last-contact">
        {l.last_contact ? (
          <>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800">
              <PhoneCall className="size-3.5" aria-hidden /> Último contato: {formatDateTime(l.last_contact.at)}
            </span>
            <p className="line-clamp-2 text-xs text-slate-600">{l.last_contact.kind ? `${OPS_LEAD_KIND_LABELS[l.last_contact.kind]}: ` : ""}{l.last_contact.body}</p>
          </>
        ) : <span className="inline-flex items-center gap-1 text-xs text-slate-500"><PhoneCall className="size-3.5" aria-hidden /> Nenhum contato registrado</span>}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className={cn("inline-flex items-center gap-1 text-xs", l.overdue ? "font-semibold text-red-600" : "text-slate-500")}>
          <CalendarClock className="size-3.5" aria-hidden />
          {l.next_action_date ? `Próxima ação: ${l.overdue ? "atrasada · " : ""}${formatDate(l.next_action_date)}` : "Sem próxima ação"}
        </span>
        {l.owner_name ? <Avatar name={l.owner_name} /> : <span className="text-xs text-slate-400">Sem responsável</span>}
      </div>
      {l.next_action && <p className="truncate text-xs text-slate-600">Próxima: {l.next_action}</p>}
      <p className="text-[11px] text-slate-400">Entrada {formatDate(l.entered_at)}</p>
    </button>
    {onRelease && (
      <button type="button" onClick={onRelease} data-testid="ops-lead-release"
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600">
        <Rocket className="size-4" aria-hidden /> Liberar para o onboarding
      </button>
    )}
    </div>
  );
}

function useOpenLead() {
  const [params, update] = useSearchParamsUpdater();
  const openId = params.get("lead");
  const release = params.get("liberar") === "1";
  const open = useCallback((id: string, toRelease = false) => update((p) => { p.set("lead", id); if (toRelease) p.set("liberar", "1"); else p.delete("liberar"); return p; }), [update]);
  const close = useCallback(() => update((p) => { p.delete("lead"); p.delete("liberar"); return p; }), [update]);
  return { openId, open, close, release };
}

type CommercialView = "funil" | "resultados" | "config";
const SUB_VIEWS: { id: CommercialView; label: string; icon: typeof Workflow; adminOnly?: boolean }[] = [
  { id: "funil", label: "Funil de vendas", icon: Workflow },
  { id: "resultados", label: "Ganhos e perdidos", icon: Trophy },
  { id: "config", label: "Configurações do comercial", icon: Settings, adminOnly: true },
];

/** Etapa 38.1: lista dos que já saíram do funil — viraram cliente (ganhos) ou foram perdidos. */
function ResultsList({ leads, stageOf, onOpen }: { leads: OpsLeadCard[]; stageOf: (l: OpsLeadCard) => string | undefined; onOpen: (id: string) => void }) {
  const [kind, setKind] = usePersistentState<"ganhos" | "perdidos">("ops.commercial.results", "ganhos");
  const won = leads.filter((l) => l.client_id);
  const lost = leads.filter((l) => !l.client_id && stageOf(l) === "perdido");
  const list = kind === "ganhos" ? won : lost;
  const total = totalsText(list);
  return (
    <div className="space-y-3" data-testid="ops-commercial-results">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg bg-slate-100 p-1" role="group" aria-label="Ganhos ou perdidos">
          {([["ganhos", `Ganhos (${won.length})`], ["perdidos", `Perdidos (${lost.length})`]] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
              className={cn("rounded-md px-3 py-1.5 text-sm font-medium", kind === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900")}>
              {label}
            </button>
          ))}
        </div>
        {total && <span className="ml-auto text-sm text-slate-600">{kind === "ganhos" ? "Valor fechado" : "Valor perdido"}: <b>{total}</b></span>}
      </div>
      <p className="text-xs text-slate-500">
        {kind === "ganhos" ? "Leads que viraram cliente: saem do funil e seguem na aba Onboarding." : "Leads marcados como perdidos, com o motivo. Para reativar, abra o lead e mude a coluna."}
      </p>
      {list.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500" data-testid="ops-results-empty">{kind === "ganhos" ? "Nenhum lead virou cliente ainda." : "Nenhum lead perdido."}</Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm" data-testid="ops-results-table">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-3">Lead</th><th className="px-4 py-3">{kind === "ganhos" ? "Situação" : "Motivo"}</th>
                <th className="px-4 py-3">Responsável</th><th className="px-4 py-3">Valor</th><th className="px-4 py-3">Entrada</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((l) => (
                <tr key={l.id} className="cursor-pointer hover:bg-blue-50/40" onClick={() => onOpen(l.id)} data-testid="ops-result-row">
                  <td className="px-4 py-3"><span className="text-xs font-semibold text-slate-400">#{l.number} </span><span className="font-semibold text-slate-900">{l.company_name}</span>
                    <span className="block text-xs text-slate-500">{[l.segment, l.origin].filter(Boolean).join(" · ") || "—"}</span></td>
                  <td className="px-4 py-3">{kind === "ganhos" ? <span className="text-xs font-semibold text-emerald-700">Virou cliente</span> : <span className="text-xs text-red-700">{l.loss_reason ?? "—"}</span>}</td>
                  <td className="px-4 py-3 text-slate-600">{l.owner_name ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{l.potential_value != null ? formatMoney(Number(l.potential_value), l.currency) : "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(l.entered_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

/** Comercial: leads da prospecção ao fechamento (separado do fluxo operacional). */
export function CommercialPage() {
  const ctx = useTasksContext();
  const perms = useMyOpsPermissions();
  const isAdmin = opsCan(perms.data, "ops.admin");
  const [params, updateParams] = useSearchParamsUpdater();
  const asked = params.get("ver") as CommercialView | null;
  const sub: CommercialView = asked === "resultados" || (asked === "config" && isAdmin) ? asked : "funil";
  const setSub = (v: CommercialView) => updateParams((p) => { if (v === "funil") p.delete("ver"); else p.set("ver", v); return p; });
  const { openId, open, close, release } = useOpenLead();
  const stages = useLeadStages();
  const reasons = useLossReasons();
  const move = useMoveLead();
  const [view, setView] = usePersistentState<TaskView>("ops.commercial.view", "kanban");
  const [q, setQ] = useState("");
  const [owner, setOwner] = useState("");
  const [origin, setOrigin] = useState("");
  const [priority, setPriority] = useState("");
  const [overdue, setOverdue] = useState(false);
  const [archived, setArchived] = useState(false);
  const [creating, setCreating] = useState(false);
  const [losing, setLosing] = useState<{ lead: OpsLeadCard; stageId: string } | null>(null);
  const [lossError, setLossError] = useState<string | null>(null);
  const debounced = useDebouncedValue(q.trim(), 300);
  const f = useMemo(() => ({ q: debounced || undefined, owner_id: owner || undefined, origin: origin || undefined, priority: priority || undefined,
    overdue: overdue || undefined, archived: archived || undefined }), [debounced, owner, origin, priority, overdue, archived]);
  const board = useLeadBoard(f);
  const allLeads = board.data?.leads ?? [];
  const stageList = stages.data ?? [];
  const categoryOf = (l: OpsLeadCard) => stageList.find((s) => s.id === l.stage_id)?.category;
  // Funil (38.1): só quem ainda está em negociação ou ganhou e espera a liberação. Quem virou cliente ou foi perdido
  // fica em "Ganhos e perdidos". A coluna Perdido continua no funil só para soltar o cartão (pede o motivo).
  const leads = allLeads.filter((l) => !l.client_id && categoryOf(l) !== "perdido");
  const columns = stageList.filter((s) => s.active || leads.some((l) => l.stage_id === s.id)).map((s) => {
    const total = totalsText(leads.filter((l) => l.stage_id === s.id));
    const rules = [s.require_previous && "só da anterior", s.require_next_action && "exige próxima ação"].filter(Boolean).join(" · ");
    if (s.category === "perdido") return { id: s.id, name: s.name, color: s.color, hint: "Solte aqui para marcar como perdido (pede o motivo)", empty: "Os perdidos ficam em “Ganhos e perdidos”" };
    const won = s.category === "ganho" ? "Use “Liberar para o onboarding” no cartão" : "";
    return { id: s.id, name: s.name, color: s.color, hint: [total, rules, won].filter(Boolean).join(" · ") || undefined };
  });
  const openTotal = totalsText(leads.filter((l) => stageList.find((s) => s.id === l.stage_id)?.category === "aberto"));
  const viewFilters = { owner_id: owner, origin, priority, overdue, archived };
  const applyView = (v: Record<string, unknown>) => {
    setOwner(typeof v.owner_id === "string" ? v.owner_id : "");
    setOrigin(typeof v.origin === "string" ? v.origin : "");
    setPriority(typeof v.priority === "string" ? v.priority : "");
    setOverdue(v.overdue === true);
    setArchived(v.archived === true);
  };
  const active = Boolean(f.q || f.owner_id || f.origin || f.priority || f.overdue || f.archived);

  async function confirmLoss(reason: string, note: string) {
    if (!losing) return;
    setLossError(null);
    try {
      await move.mutateAsync({ id: losing.lead.id, version: losing.lead.version, stageId: losing.stageId, lossReason: reason, lossNote: note });
      setLosing(null);
    } catch (err) {
      setLossError(errorMessage(err));
      setLosing(null);
    }
  }

  return (
    <div className="space-y-4" data-testid="ops-commercial">
      <OpsModuleHeader icon={Handshake} title="Comercial" description="Vendas, separadas do onboarding e da operação: leads da prospecção ao contrato pago. Quem fecha contrato é liberado para o Onboarding." />
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3" role="tablist" aria-label="Partes do comercial">
        {SUB_VIEWS.filter((v) => !v.adminOnly || isAdmin).map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={sub === id} onClick={() => setSub(id)} data-testid={`ops-commercial-tab-${id}`}
            className={cn("inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium",
              sub === id ? "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900")}>
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>
      {sub === "config" ? (
        <div className="space-y-8" data-testid="ops-commercial-config">
          <LeadStagesSettings />
          <LossReasonsSettings />
        </div>
      ) : (<>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" aria-hidden />
          <Input aria-label="Buscar lead" placeholder="Buscar por empresa, contato, segmento ou #número" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {sub === "funil" && <ViewToggle view={view} onChange={setView} canKanban />}
        <Button onClick={() => setCreating(true)} disabled={!stages.data}><Plus className="size-4" aria-hidden /> Novo lead</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Filtrar por responsável" className="w-auto" value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="">Todos os responsáveis</option>
          <option value="nenhum">Sem responsável</option>
          {ctx.directory.people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
        </Select>
        <Select aria-label="Filtrar por origem" className="w-auto" value={origin} onChange={(e) => setOrigin(e.target.value)}>
          <option value="">Todas as origens</option>
          {(board.data?.origins ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
        </Select>
        <Select aria-label="Filtrar por prioridade" className="w-auto" value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">Todas as prioridades</option>
          {OPS_PRIORITIES.map((p) => <option key={p} value={p}>{OPS_PRIORITY_LABELS[p]}</option>)}
        </Select>
        <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={overdue} onChange={(e) => setOverdue(e.target.checked)} /> Próxima ação atrasada</label>
        <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Só arquivados</label>
        {openTotal && <span className="ml-auto text-sm text-slate-600" data-testid="ops-commercial-total">Em negociação: <b>{openTotal}</b></span>}
      </div>
      <SavedViews page="comercial" keys={["owner_id", "origin", "priority", "overdue", "archived"]} current={viewFilters} onApply={applyView} />

      {lossError && <Alert tone="error">{lossError}</Alert>}
      {board.error || stages.error ? <Alert tone="error">{errorMessage(board.error ?? stages.error)}</Alert> : null}
      {board.isLoading || stages.isLoading ? (
        <ListSkeleton label="Carregando" rows={6} />
      ) : sub === "resultados" ? (
        <ResultsList leads={allLeads} stageOf={categoryOf} onOpen={open} />
      ) : leads.length === 0 ? (
        <Card className="space-y-2 p-8 text-center" data-testid="ops-commercial-empty">
          <Handshake className="mx-auto size-8 text-slate-300" aria-hidden />
          <p className="font-medium text-slate-900">{active ? "Nenhum lead com esses filtros." : "Nenhum lead em negociação."}</p>
          {!active && <p className="text-sm text-slate-500">Use "Novo lead" para cadastrar o primeiro.</p>}
        </Card>
      ) : view === "kanban" ? (
        <DndBoard items={leads} columns={columns} getId={(l) => l.id} getLabel={(l) => `#${l.number}`} columnOf={(l) => l.stage_id}
          canDrag={(l) => !l.archived_at} empty="Nenhum lead"
          onMove={async (l, to) => {
            if (stageList.find((s) => s.id === to)?.category === "perdido") { setLosing({ lead: l, stageId: to }); return; }
            await move.mutateAsync({ id: l.id, version: l.version, stageId: to });
          }}
          renderCard={(l) => <LeadCard l={l} onOpen={() => open(l.id)} onRelease={categoryOf(l) === "ganho" && !l.archived_at ? () => open(l.id, true) : undefined} />} />
      ) : (
        <Card className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm" data-testid="ops-lead-table">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr><th className="px-4 py-3">Lead</th><th className="px-4 py-3">Coluna</th><th className="px-4 py-3">Responsável</th>
                <th className="px-4 py-3">Valor</th><th className="px-4 py-3">Próxima ação</th><th className="px-4 py-3">Prioridade</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leads.map((l) => {
                const s = stageList.find((x) => x.id === l.stage_id);
                return (
                  <tr key={l.id} className="cursor-pointer hover:bg-blue-50/40" onClick={() => open(l.id)} data-testid="ops-lead-row">
                    <td className="px-4 py-3"><span className="text-xs font-semibold text-slate-400">#{l.number} </span><span className="font-semibold text-slate-900">{l.company_name}</span>
                      <span className="block text-xs text-slate-500">{[l.contact_name, l.segment].filter(Boolean).join(" · ")}</span></td>
                    <td className="px-4 py-3"><span className="inline-flex items-center gap-1.5 text-xs font-semibold"><span className="size-2 rounded-full" style={{ background: s?.color }} aria-hidden />{s?.name}</span></td>
                    <td className="px-4 py-3 text-slate-600">{l.owner_name ?? "—"}</td>
                    <td className="px-4 py-3 text-slate-600">{l.potential_value != null ? formatMoney(Number(l.potential_value), l.currency) : "—"}</td>
                    <td className={cn("px-4 py-3", l.overdue ? "font-semibold text-red-600" : "text-slate-600")}>
                      {l.next_action ? `${l.next_action}${l.next_action_date ? ` · ${formatDate(l.next_action_date)}` : ""}` : "—"}</td>
                    <td className="px-4 py-3"><PriorityBadge priority={l.priority} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      <p className="text-xs text-slate-500">Totais somados só dentro da mesma moeda. Hoje: {formatDate(opsToday())}.</p>
      </>)}

      {creating && stages.data && <LeadFormModal lead={null} stages={stages.data} ctx={ctx} onClose={() => setCreating(false)} onSaved={open} />}
      {losing && <LossModal reasons={reasons.data ?? []} busy={move.isPending} onCancel={() => setLosing(null)} onConfirm={confirmLoss} />}
      {openId && <LeadDrawer key={openId} id={openId} ctx={ctx} onClose={close} focusRelease={release} />}
    </div>
  );
}

export function CommercialRoute() {
  return (
    <RequireOps permission="ops.commercial">
      <CommercialPage />
    </RequireOps>
  );
}
