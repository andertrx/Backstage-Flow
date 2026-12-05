import { OPS_PRIORITIES, OPS_PRIORITY_LABELS, OPS_STATUS_CATEGORIES, opsCleanViewFilters, opsToday } from "@backstage/shared";
import { ClipboardList, Columns3, List, Plus, Search } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Alert } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Input, Select } from "@/components/ui/field.tsx";
import { cn } from "@/lib/cn.ts";
import { errorMessage } from "@/lib/errors.ts";
import { useDebouncedValue } from "@/lib/useDebouncedValue.ts";
import { usePersistentState } from "@/lib/usePersistentState.ts";
import { KanbanBoard } from "./KanbanBoard.tsx";
import { SavedViews } from "./SavedViews.tsx";
import { LinhasSubtarefas, SetaSubtarefas } from "./SubtarefasResumo.tsx";
import { DueLabel, ParentTag, PeopleStack, PriorityBadge, StatusPill, SubtaskBadge } from "./TaskBits.tsx";
import { TaskFormModal } from "./TaskFormModal.tsx";
import { type OpsTaskFilters, type OpsTaskRow, useOpsTasks } from "./tasksApi.ts";
import { TaskDetailHost, type TasksContext, useOpenTask, useTasksContext } from "./tasksContext.tsx";
import { ListSkeleton } from "@/components/ui/skeleton.tsx";

export type TaskView = "lista" | "kanban";

export function ViewToggle({ view, onChange, canKanban }: { view: TaskView; onChange: (v: TaskView) => void; canKanban: boolean }) {
  if (!canKanban) return null;
  const item = (v: TaskView, label: string, Icon: typeof List) => (
    <button type="button" onClick={() => onChange(v)} aria-pressed={view === v}
      className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition",
        view === v ? "bg-white text-blue-700 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800")}>
      <Icon className="size-4" aria-hidden />{label}
    </button>
  );
  return <div className="inline-flex rounded-lg bg-slate-100 p-1" role="group" aria-label="Forma de ver">{item("kanban", "Kanban", Columns3)}{item("lista", "Lista", List)}</div>;
}

export function TaskTable({ tasks, ctx, today, onOpen }: { tasks: OpsTaskRow[]; ctx: TasksContext; today: string; onOpen: (id: string) => void }) {
  const sectorById = new Map(ctx.sectors.map((s) => [s.id, s]));
  // Etapa 62.3: tarefas com as subtarefas abertas logo abaixo (a setinha abre e fecha).
  const [abertas, setAbertas] = useState<Set<string>>(() => new Set());
  const alternar = (id: string) => setAbertas((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <Card className="overflow-x-auto">
      <table className="min-w-full divide-y divide-slate-200 text-sm" data-testid="ops-task-table">
        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="py-3 pl-9 pr-4">Tarefa</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Prioridade</th>
            <th className="px-4 py-3">Setor</th>
            <th className="px-4 py-3">Responsáveis</th>
            <th className="px-4 py-3">Prazo</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {tasks.map((t) => (
            <Fragment key={t.id}>
            <tr className="cursor-pointer hover:bg-blue-50/40" onClick={() => onOpen(t.id)} data-testid="ops-task-row">
              <td className="py-3 pl-2 pr-4">
                <span className="flex items-start gap-1">
                <SetaSubtarefas task={t} aberto={abertas.has(t.id)} onToggle={() => alternar(t.id)} />
                <button type="button" className="text-left" onClick={(e) => { e.stopPropagation(); onOpen(t.id); }}>
                  <span className="text-xs font-semibold text-slate-400">#{t.number} </span>
                  <span className="font-semibold text-slate-900">{t.title}</span>{" "}<SubtaskBadge task={t} />
                  <ParentTag task={t} />
                  <span className="block text-xs text-slate-500">{t.client_name ?? "Tarefa interna"}{t.blockers > 0 ? " · depende de outra tarefa" : ""}</span>
                </button>
                </span>
              </td>
              <td className="px-4 py-3"><StatusPill name={t.status_name} color={t.status_color} /></td>
              <td className="px-4 py-3"><PriorityBadge priority={t.priority} /></td>
              <td className="px-4 py-3 text-slate-600">{sectorById.get(t.sector_id)?.name ?? "—"}</td>
              <td className="px-4 py-3"><PeopleStack people={t.people} /></td>
              <td className="px-4 py-3"><DueLabel task={t} today={today} /></td>
            </tr>
            {abertas.has(t.id) && <LinhasSubtarefas parentId={t.id} today={today} sectorName={(id) => sectorById.get(id)?.name ?? "—"} onOpen={onOpen} />}
            </Fragment>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** Filtros da Central de Tarefas que podem vir de um atalho ou de uma visão salva. */
export const TASK_VIEW_KEYS = ["client_id", "sector_id", "status_ids", "priorities", "person_id", "due", "abertas", "archived", "top_only"] as const;
const OPEN_CATEGORIES = OPS_STATUS_CATEGORIES.filter((c) => c !== "concluido" && c !== "cancelado");
const DUE_VALUES = ["atrasadas", "hoje", "semana", "sem_prazo"];

function tasksFiltersFrom(src: Record<string, unknown>): Omit<OpsTaskFilters, "q"> {
  const clean = opsCleanViewFilters(src, TASK_VIEW_KEYS);
  const out: Omit<OpsTaskFilters, "q"> = {};
  for (const k of ["client_id", "sector_id", "person_id"] as const) if (typeof clean[k] === "string") out[k] = clean[k];
  for (const k of ["status_ids", "priorities"] as const) {
    const v = clean[k];
    if (typeof v === "string") out[k] = [v]; else if (Array.isArray(v)) out[k] = v;
  }
  if (typeof clean.due === "string" && DUE_VALUES.includes(clean.due)) out.due = clean.due as OpsTaskFilters["due"];
  if (clean.abertas === true || clean.abertas === "1") out.categories = [...OPEN_CATEGORIES];
  if (clean.top_only === true || clean.top_only === "true" || clean.top_only === "1") out.top_only = true;
  if (clean.archived === true || clean.archived === "true") out.archived = true;
  return out;
}

/** Central de Tarefas (36.2): todas as tarefas que a pessoa pode ver, em lista ou Kanban. */
export function TasksPage() {
  const ctx = useTasksContext();
  const { open } = useOpenTask();
  const canKanban = ctx.can("ops.kanban.view");
  const [savedView, setView] = usePersistentState<TaskView>("ops.tasks.view", "kanban");
  const view: TaskView = canKanban ? savedView : "lista";
  const [q, setQ] = useState("");
  const [params] = useSearchParams();
  // Atalhos do Painel chegam com filtros no endereço (?due=atrasadas&sector_id=…).
  // Etapa 62.3/62.4 (pedido do Ander): "Só principais" vem ligado quando a tela abre sem filtro — as subtarefas aparecem
  // dentro da principal (setinha na Lista, rodapé no cartão). Um clique desliga e mostra todas soltas.
  const [filters, setFilters] = useState<Omit<OpsTaskFilters, "q">>(() => {
    const src = Object.fromEntries(params);
    const temFiltro = TASK_VIEW_KEYS.some((k) => k in src);
    return temFiltro ? tasksFiltersFrom(src) : { top_only: true };
  });
  const [creating, setCreating] = useState(false);
  const debounced = useDebouncedValue(q.trim(), 300);
  const f = useMemo(() => ({ ...filters, q: debounced || undefined, archived: view === "kanban" ? false : filters.archived }), [filters, debounced, view]);
  const tasks = useOpsTasks(f, !ctx.loading);
  const today = opsToday();
  const set = (k: keyof OpsTaskFilters, v: string | boolean) => setFilters((p) => {
    const next = { ...p } as Record<string, unknown>;
    if (v === "" || v === false) delete next[k]; else next[k] = k === "status_ids" || k === "priorities" ? [v] : v;
    return next as OpsTaskFilters;
  });
  const PADRAO = { top_only: true };
  const active = JSON.stringify(filters) !== JSON.stringify(PADRAO) || Boolean(debounced);

  return (
    <div className="space-y-4" data-testid="ops-tasks">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-slate-400" aria-hidden />
          <Input aria-label="Buscar tarefa" placeholder="Buscar por título, descrição, cliente ou #número" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <ViewToggle view={view} onChange={setView} canKanban={canKanban} />
        {ctx.can("ops.tasks.create") && <Button onClick={() => setCreating(true)} disabled={ctx.loading}><Plus className="size-4" aria-hidden /> Nova tarefa</Button>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label="Filtrar por cliente" className="w-auto" value={filters.client_id ?? ""} onChange={(e) => set("client_id", e.target.value)}>
          <option value="">Todos os clientes</option>
          {ctx.directory.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select aria-label="Filtrar por setor" className="w-auto" value={filters.sector_id ?? ""} onChange={(e) => set("sector_id", e.target.value)}>
          <option value="">Todos os setores</option>
          {ctx.sectors.filter((s) => s.status !== "arquivado").map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
        {view === "lista" && (
          <Select aria-label="Filtrar por status" className="w-auto" value={filters.status_ids?.[0] ?? ""} onChange={(e) => set("status_ids", e.target.value)}>
            <option value="">Todos os status</option>
            {ctx.statuses.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        )}
        <Select aria-label="Filtrar por prioridade" className="w-auto" value={filters.priorities?.[0] ?? ""} onChange={(e) => set("priorities", e.target.value)}>
          <option value="">Todas as prioridades</option>
          {OPS_PRIORITIES.map((p) => <option key={p} value={p}>{OPS_PRIORITY_LABELS[p]}</option>)}
        </Select>
        <Select aria-label="Filtrar por responsável" className="w-auto" value={filters.person_id ?? ""} onChange={(e) => set("person_id", e.target.value)}>
          <option value="">Todas as pessoas</option>
          <option value="nenhum">Sem responsável</option>
          {ctx.directory.people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
        </Select>
        <Select aria-label="Filtrar por prazo" className="w-auto" value={filters.due ?? ""} onChange={(e) => set("due", e.target.value)}>
          <option value="">Qualquer prazo</option>
          <option value="atrasadas">Atrasadas</option>
          <option value="hoje">Vencem hoje</option>
          <option value="semana">Próximos 7 dias</option>
          <option value="sem_prazo">Sem prazo</option>
        </Select>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={Boolean(filters.categories)} onChange={(e) => setFilters((p) => {
            const next = { ...p };
            if (e.target.checked) next.categories = [...OPEN_CATEGORIES]; else delete next.categories;
            return next;
          })} /> Só em aberto
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={Boolean(filters.top_only)} onChange={(e) => set("top_only", e.target.checked)} /> Só principais
        </label>
        {view === "lista" && (
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={Boolean(filters.archived)} onChange={(e) => set("archived", e.target.checked)} /> Só arquivadas
          </label>
        )}
        {active && <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => { setFilters(PADRAO); setQ(""); }}>Limpar filtros</Button>}
      </div>
      <SavedViews page="tarefas" keys={TASK_VIEW_KEYS} current={{ ...filters, abertas: Boolean(filters.categories) }} onApply={(v) => setFilters(tasksFiltersFrom(v))} />

      {ctx.error || tasks.error ? <Alert tone="error">{errorMessage(ctx.error ?? tasks.error)}</Alert> : null}
      {ctx.loading || tasks.isLoading ? (
        <ListSkeleton label="Carregando" rows={6} />
      ) : view === "kanban" ? (
        <KanbanBoard tasks={tasks.data ?? []} statuses={ctx.statuses} sectors={ctx.sectors} today={today}
          canMove={ctx.can("ops.cards.move") || ctx.can("ops.tasks.edit")} onOpen={open} />
      ) : (tasks.data ?? []).length === 0 ? (
        <Card className="space-y-2 p-8 text-center" data-testid="ops-tasks-empty">
          <ClipboardList className="mx-auto size-8 text-slate-300" aria-hidden />
          <p className="font-medium text-slate-900">{active ? "Nenhuma tarefa com esses filtros." : "Nenhuma tarefa ainda."}</p>
        </Card>
      ) : (
        <TaskTable tasks={tasks.data ?? []} ctx={ctx} today={today} onOpen={open} />
      )}
      {(tasks.data?.length ?? 0) >= 500 && <p className="text-xs text-slate-500">Mostrando as 500 primeiras. Use os filtros para achar as demais.</p>}

      {creating && (
        <TaskFormModal detail={null} sectors={ctx.sectors} statuses={ctx.statuses} directory={ctx.directory} me={ctx.me} mySector={ctx.mySector}
          canAssign={ctx.can("ops.tasks.assign")} canChangeSector onClose={() => setCreating(false)} onSaved={open} />
      )}
      <TaskDetailHost ctx={ctx} />
    </div>
  );
}
