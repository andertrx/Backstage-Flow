import { OPS_PRIORITIES, OPS_PRIORITY_LABELS, type OpsPriority, opsIsClosed } from "@backstage/shared";
import { CalendarClock, CalendarPlus, Check, Flag, Layers, Users, X } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/cn.ts";
import { errorMessage } from "@/lib/errors.ts";
import type { OpsSector } from "../api.ts";
import { PeopleStack } from "./TaskBits.tsx";
import { type OpsStatus, type OpsTaskDetail, type OpsTaskInput, useSaveTask, useSetTaskStatus } from "./tasksApi.ts";

/**
 * Etapa 62.1 — tela da tarefa no estilo ClickUp: título, descrição e atributos editáveis no lugar.
 * Cada mudança salva só aquele campo (o resto vai como está), com a mesma checagem de permissão e versão no banco.
 */

/** Os dados atuais da tarefa no formato de gravação (o que não muda vai igual). */
export function inputFromDetail(d: OpsTaskDetail): OpsTaskInput {
  const t = d.task;
  return {
    title: t.title, description: t.description ?? "", client_id: t.client_id ?? "", sector_id: t.sector_id, priority: t.priority,
    start_date: t.start_date ?? "", due_date: t.due_date ?? "",
    effort_hours: t.effort_hours != null ? String(t.effort_hours).replace(".", ",") : "",
    visibility: t.visibility, tags: d.tags, client_stage_id: t.client_stage_id ?? "", mandatory: t.mandatory,
  };
}

/** Salvar um campo só. Devolve a mensagem de erro (ou null). */
export function useInlineSave(d: OpsTaskDetail) {
  const save = useSaveTask();
  const run = async (patch: Partial<OpsTaskInput>): Promise<string | null> => {
    try {
      await save.mutateAsync({ id: d.task.id, version: d.task.version, input: { ...inputFromDetail(d), ...patch } });
      return null;
    } catch (err) {
      return errorMessage(err);
    }
  };
  return { run, pending: save.isPending };
}

/** Título grande: um clique vira campo; Enter salva, Esc desiste. */
export function InlineTitle({ detail, canEdit, onError }: { detail: OpsTaskDetail; canEdit: boolean; onError: (m: string | null) => void }) {
  const t = detail.task;
  const { run, pending } = useInlineSave(detail);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(t.title);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (!editing) setValue(t.title); }, [t.title, editing]);
  useEffect(() => { if (editing) { ref.current?.focus(); ref.current?.select(); } }, [editing]);

  async function commit() {
    const v = value.trim();
    if (v === t.title) return setEditing(false);
    if (v.length < 3) return onError("Escreva o título (mínimo 3 letras).");
    const err = await run({ title: v });
    onError(err);
    if (!err) setEditing(false);
  }
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter") { e.preventDefault(); void commit(); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setValue(t.title); setEditing(false); onError(null); }
  }

  if (editing) {
    return (
      <textarea ref={ref} value={value} rows={2} maxLength={200} disabled={pending} aria-label="Título da tarefa" data-testid="ops-task-title-input"
        onChange={(e) => setValue(e.target.value.replace(/\n/g, " "))} onKeyDown={onKey} onBlur={() => void commit()}
        className="w-full resize-none rounded-lg border-0 bg-white px-2 py-1 text-xl font-bold text-slate-900 ring-2 ring-blue-500 focus:outline-none" />
    );
  }
  return (
    <h2 className="text-xl font-bold leading-snug text-slate-900 [overflow-wrap:anywhere]" data-testid="ops-task-title">
      {canEdit ? (
        <button type="button" onClick={() => setEditing(true)} title="Clique para mudar o título"
          className="rounded-md px-1 -mx-1 text-left hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-blue-500">{t.title}</button>
      ) : t.title}
    </h2>
  );
}

/** Descrição: um clique abre o campo, com Salvar e Cancelar. */
export function InlineDescription({ detail, canEdit, onError }: { detail: OpsTaskDetail; canEdit: boolean; onError: (m: string | null) => void }) {
  const t = detail.task;
  const { run, pending } = useInlineSave(detail);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(t.description ?? "");
  useEffect(() => { if (!editing) setValue(t.description ?? ""); }, [t.description, editing]);

  async function commit() {
    const err = await run({ description: value });
    onError(err);
    if (!err) setEditing(false);
  }
  if (editing) {
    return (
      <div className="space-y-2">
        <textarea value={value} rows={5} maxLength={5000} autoFocus aria-label="Descrição da tarefa" data-testid="ops-task-description-input"
          onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setEditing(false); } }}
          className="w-full rounded-xl border-0 bg-white p-3 text-sm text-slate-800 ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-blue-600" />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" className="px-3 py-1.5 text-xs" onClick={() => setEditing(false)}><X className="size-3.5" aria-hidden /> Cancelar</Button>
          <Button type="button" className="px-3 py-1.5 text-xs" loading={pending} onClick={() => void commit()}><Check className="size-3.5" aria-hidden /> Salvar</Button>
        </div>
      </div>
    );
  }
  if (!t.description && !canEdit) return null;
  return canEdit ? (
    <button type="button" onClick={() => setEditing(true)} data-testid="ops-task-description"
      className={cn("block w-full whitespace-pre-wrap break-words rounded-xl p-3 text-left text-sm transition hover:ring-1 hover:ring-slate-300",
        t.description ? "bg-slate-50 text-slate-700" : "border border-dashed border-slate-300 text-slate-400")}>
      {t.description || "Adicionar uma descrição…"}
    </button>
  ) : (
    <p className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 text-sm text-slate-700" data-testid="ops-task-description">{t.description}</p>
  );
}

const PRIORITY_FLAG: Record<OpsPriority, string> = { baixa: "text-slate-400", media: "text-sky-500", alta: "text-amber-500", urgente: "text-red-500" };

/** Um atributo da barra: rótulo pequeno em cima e o valor (editável) embaixo. */
function Attr({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">{icon}{label}</p>
      <div className="flex min-h-8 items-center">{children}</div>
    </div>
  );
}

const fieldBase = "h-8 max-w-full rounded-lg border-0 bg-transparent py-1 pl-2 pr-7 text-sm font-medium text-slate-800 ring-1 ring-inset ring-transparent hover:bg-slate-50 hover:ring-slate-200 focus:ring-2 focus:ring-blue-600 disabled:cursor-not-allowed disabled:opacity-60";

/**
 * Barra de atributos (Status, Responsáveis, Prazo, Início, Prioridade, Setor). Quem pode mudar, muda ali mesmo;
 * quem não pode, só vê. Responsáveis leva até a seção Pessoas (onde se troca com a regra de sempre).
 */
export function AttributeBar({ detail, statuses, sectors, today, onError, onPeople }: {
  detail: OpsTaskDetail; statuses: OpsStatus[]; sectors: OpsSector[]; today: string; onError: (m: string | null) => void; onPeople: () => void;
}) {
  const t = detail.task;
  const setStatus = useSetTaskStatus();
  const { run, pending } = useInlineSave(detail);
  const archived = Boolean(t.archived_at);
  const canEdit = detail.can.edit && !archived;
  const canMove = detail.can.move && !archived;
  const canSector = canEdit && detail.can.sector;
  const status = statuses.find((s) => s.id === t.status_id);
  const late = Boolean(t.due_date && t.due_date < today && !opsIsClosed(t.category));
  const sectorOptions = sectors.filter((s) => s.status === "ativo" || s.id === t.sector_id);

  async function patch(p: Partial<OpsTaskInput>) {
    const err = await run(p);
    onError(err);
  }
  async function changeStatus(statusId: string) {
    onError(null);
    try { await setStatus.mutateAsync({ id: t.id, version: t.version, statusId }); } catch (err) { onError(errorMessage(err)); }
  }
  function changeDate(field: "start_date" | "due_date", v: string) {
    const start = field === "start_date" ? v : t.start_date ?? "";
    const due = field === "due_date" ? v : t.due_date ?? "";
    if (start && due && due < start) return onError("O prazo não pode ser antes do início.");
    void patch({ [field]: v });
  }

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl bg-white p-3 ring-1 ring-slate-200 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]" data-testid="ops-task-attributes">
      <Attr label="Status" icon={<span className="size-2 rounded-full" style={{ background: t.status_color }} aria-hidden />}>
        {canMove ? (
          <select aria-label="Status da tarefa" value={t.status_id} disabled={setStatus.isPending} onChange={(e) => void changeStatus(e.target.value)} data-testid="ops-task-status"
            className={cn(fieldBase, "rounded-full font-semibold")} style={{ background: `${status?.color ?? t.status_color}24` }}>
            {statuses.filter((s) => s.active || s.id === t.status_id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold text-slate-800" style={{ background: `${t.status_color}24` }}>{t.status_name}</span>
        )}
      </Attr>
      <Attr label="Responsáveis" icon={<Users className="size-3" aria-hidden />}>
        <button type="button" onClick={onPeople} className="rounded-lg px-1 py-0.5 hover:bg-slate-50" aria-label="Ver e mudar as pessoas da tarefa" data-testid="ops-task-attr-people">
          <PeopleStack people={detail.people} />
        </button>
      </Attr>
      <Attr label="Prazo" icon={<CalendarClock className="size-3" aria-hidden />}>
        {canEdit ? (
          <input type="date" aria-label="Prazo" value={t.due_date ?? ""} disabled={pending} onChange={(e) => changeDate("due_date", e.target.value)} data-testid="ops-task-due"
            className={cn(fieldBase, "pr-2", late && "text-red-600")} />
        ) : <span className={cn("px-2 text-sm font-medium", late ? "text-red-600" : "text-slate-800")}>{t.due_date ? t.due_date.split("-").reverse().join("/") : "Sem prazo"}</span>}
      </Attr>
      <Attr label="Início" icon={<CalendarPlus className="size-3" aria-hidden />}>
        {canEdit ? (
          <input type="date" aria-label="Início" value={t.start_date ?? ""} disabled={pending} onChange={(e) => changeDate("start_date", e.target.value)} data-testid="ops-task-start"
            className={cn(fieldBase, "pr-2")} />
        ) : <span className="px-2 text-sm text-slate-800">{t.start_date ? t.start_date.split("-").reverse().join("/") : "—"}</span>}
      </Attr>
      <Attr label="Prioridade" icon={<Flag className={cn("size-3", PRIORITY_FLAG[t.priority])} aria-hidden />}>
        {canEdit ? (
          <select aria-label="Prioridade" value={t.priority} disabled={pending} onChange={(e) => void patch({ priority: e.target.value as OpsPriority })} data-testid="ops-task-priority" className={fieldBase}>
            {OPS_PRIORITIES.map((p) => <option key={p} value={p}>{OPS_PRIORITY_LABELS[p]}</option>)}
          </select>
        ) : <span className="px-2 text-sm font-medium text-slate-800">{OPS_PRIORITY_LABELS[t.priority]}</span>}
      </Attr>
      <Attr label="Setor" icon={<Layers className="size-3" aria-hidden />}>
        {canSector ? (
          <select aria-label="Setor da tarefa" value={t.sector_id} disabled={pending} onChange={(e) => void patch({ sector_id: e.target.value })} data-testid="ops-task-sector" className={fieldBase}>
            {sectorOptions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        ) : <span className="truncate px-2 text-sm font-medium text-slate-800">{sectors.find((s) => s.id === t.sector_id)?.name ?? "—"}</span>}
      </Attr>
    </div>
  );
}

