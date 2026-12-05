import { OPS_PRIORITY_LABELS, type OpsPriority, opsIsClosed } from "@backstage/shared";
import { CalendarClock, CornerDownRight, Link2, ListTree, MessageSquare, Paperclip } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn.ts";
import { formatDate } from "@/lib/format.ts";
import type { OpsTaskPerson, OpsTaskRow } from "./tasksApi.ts";
import { SubtarefasNoCartao } from "./SubtarefasResumo.tsx";

export function initials(name: string) {
  return name.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase() || "?";
}

export function StatusPill({ name, color }: { name: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold text-slate-800"
      style={{ background: `${color}24` }}>
      <span className="size-2 rounded-full" style={{ background: color }} aria-hidden />
      {name}
    </span>
  );
}

const PRIORITY_STYLE: Record<OpsPriority, { box: string; dot: string }> = {
  baixa: { box: "bg-slate-100 text-slate-600", dot: "bg-slate-400" },
  media: { box: "bg-sky-50 text-sky-700", dot: "bg-sky-500" },
  alta: { box: "bg-amber-50 text-amber-800", dot: "bg-amber-500" },
  urgente: { box: "bg-red-50 text-red-700", dot: "bg-red-500" },
};

/** Prioridade: pontinho colorido + nome (a cor é a mesma em todo o sistema). */
export function PriorityBadge({ priority }: { priority: OpsPriority }) {
  const s = PRIORITY_STYLE[priority];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", s.box)}>
      <span className={cn("size-1.5 rounded-full", s.dot)} aria-hidden />
      {OPS_PRIORITY_LABELS[priority]}
    </span>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span title={name} className={cn("flex size-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-accent-500 text-[10px] font-bold text-white ring-2 ring-white", className)}>
      {initials(name)}
    </span>
  );
}

/** Responsáveis (principal primeiro). Aprovadores e observadores ficam no detalhe. */
export function PeopleStack({ people }: { people: OpsTaskPerson[] }) {
  const doers = people.filter((p) => p.role === "principal" || p.role === "adicional");
  if (!doers.length) return <span className="text-xs font-medium text-red-600" data-testid="no-principal">Sem responsável</span>;
  return (
    <span className="flex -space-x-1.5" aria-label={`Responsáveis: ${doers.map((p) => p.name).join(", ")}`}>
      {doers.slice(0, 3).map((p) => <Avatar key={p.user_id} name={p.name} />)}
      {doers.length > 3 && <span className="flex size-6 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600 ring-2 ring-white">+{doers.length - 3}</span>}
    </span>
  );
}

export function DueLabel({ task, today }: { task: Pick<OpsTaskRow, "due_date" | "category">; today: string }) {
  if (!task.due_date) return <span className="text-xs text-slate-400">Sem prazo</span>;
  const late = task.due_date < today && !opsIsClosed(task.category);
  const isToday = task.due_date === today && !opsIsClosed(task.category);
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", late ? "text-red-600" : isToday ? "text-amber-700" : "text-slate-500")}>
      <CalendarClock className="size-3.5" aria-hidden />
      {late ? "Atrasada · " : isToday ? "Hoje · " : ""}{formatDate(task.due_date)}
    </span>
  );
}

function Counter({ icon, n, label }: { icon: ReactNode; n: number; label: string }) {
  if (!n) return null;
  return <span className="inline-flex items-center gap-0.5 text-xs text-slate-500" aria-label={`${n} ${label}`}>{icon}{n}</span>;
}

/** T5.32: selo "▸ 2/5" (subtarefas concluídas / total) e, na subtarefa, "↳ de #N". */
export function SubtaskBadge({ task }: { task: OpsTaskRow }) {
  if (!task.subtasks_total) return null;
  const all = task.subtasks_done === task.subtasks_total;
  return (
    <span data-testid="ops-subtask-badge" title={`${task.subtasks_done} de ${task.subtasks_total} subtarefas concluídas`}
      className={cn("inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold", all ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600")}>
      <ListTree className="size-3" aria-hidden />{task.subtasks_done}/{task.subtasks_total}
    </span>
  );
}

export function ParentTag({ task }: { task: OpsTaskRow }) {
  if (!task.parent_id) return null;
  return (
    <span data-testid="ops-parent-tag" className="inline-flex max-w-full items-center gap-1 text-[11px] font-medium text-blue-700" title={task.parent_title ?? undefined}>
      <CornerDownRight className="size-3 shrink-0" aria-hidden />
      <span className="truncate">de #{task.parent_number}{task.parent_title ? ` ${task.parent_title}` : ""}</span>
    </span>
  );
}

/** Cartão da tarefa (Kanban e Minhas tarefas). */
export function TaskCard({ task, today, sectorName, sectorColor, onOpen, showStatus }: {
  task: OpsTaskRow;
  today: string;
  sectorName?: string;
  sectorColor?: string;
  onOpen: () => void;
  showStatus?: boolean;
}) {
  // Etapa 62.3: o cartão virou um bloco com o botão principal e, embaixo, as subtarefas (que abrem no próprio cartão).
  return (
    <div data-testid="ops-task-card" className="overflow-hidden rounded-xl bg-white shadow-card ring-1 ring-slate-200/80 transition duration-150 hover:-translate-y-0.5 hover:shadow-elevated hover:ring-brand-300">
    <button type="button" onClick={onOpen} data-testid="ops-task-card-open"
      className="block w-full space-y-2 p-3.5 text-left focus-visible:outline-2 focus-visible:outline-brand-600">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-400">#{task.number}</span>
        <PriorityBadge priority={task.priority} />
      </div>
      <ParentTag task={task} />
      {task.client_name && <p className="break-words text-base font-bold leading-tight text-blue-900" data-testid="ops-task-card-client">{task.client_name}</p>}
      <p className="line-clamp-2 text-sm font-medium text-slate-700">{task.title}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {showStatus && <StatusPill name={task.status_name} color={task.status_color} />}
        {sectorName && (
          <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-medium text-slate-700" style={{ background: `${sectorColor ?? "#64748B"}1f` }}>
            <span className="size-1.5 rounded-full" style={{ background: sectorColor }} aria-hidden />{sectorName}
          </span>
        )}
        {task.tags.slice(0, 3).map((t) => <span key={t} className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{t}</span>)}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
        <DueLabel task={task} today={today} />
        <span className="flex items-center gap-2">
          {task.blockers > 0 && <span className="inline-flex items-center gap-0.5 text-xs font-medium text-red-600" title="Depende de tarefa ainda aberta"><Link2 className="size-3.5" aria-hidden />{task.blockers}</span>}
          <Counter icon={<MessageSquare className="size-3.5" aria-hidden />} n={task.comments} label="comentários" />
          <Counter icon={<Paperclip className="size-3.5" aria-hidden />} n={task.attachments} label="anexos" />
          <PeopleStack people={task.people} />
        </span>
      </div>
    </button>
    <SubtarefasNoCartao task={task} today={today} />
    </div>
  );
}
