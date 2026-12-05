import { opsIsClosed } from "@backstage/shared";
import { Check, ChevronRight, CornerDownRight, ListTree } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn.ts";
import { errorMessage } from "@/lib/errors.ts";
import { toast } from "@/lib/toastStore.ts";
import { useOpenTask } from "./tasksContext.tsx";
import { Avatar, DueLabel, PeopleStack, PriorityBadge, StatusPill } from "./TaskBits.tsx";
import { type OpsTaskRow, useOpsStatuses, useOpsTasks, useSetTaskStatus } from "./tasksApi.ts";

/**
 * Etapa 62.3 — subtarefas nas listas, estilo ClickUp: na Lista, a setinha abre as subtarefas logo abaixo da principal;
 * no Kanban (e em Minhas tarefas e Filas), "2/5 subtarefas" abre uma minilista no cartão, onde dá para concluir ali mesmo.
 * As subtarefas vêm do banco só quando a pessoa abre (e só as que ela pode ver).
 */

/** Subtarefas de uma tarefa, na ordem da principal. Só busca quando `enabled`. */
export function useSubtarefasDe(parentId: string, enabled: boolean) {
  const q = useOpsTasks({ parent_id: parentId }, enabled);
  const subs = useMemo(() => [...(q.data ?? [])].sort((a, b) => (a.sub_position ?? a.number) - (b.sub_position ?? b.number) || a.number - b.number), [q.data]);
  return { subs, loading: q.isPending && enabled, error: q.error };
}

/** Bolinha de concluir/reabrir (usa o primeiro status ativo de "concluído" ou de "aberto"). */
function Bolinha({ t }: { t: OpsTaskRow }) {
  const statuses = useOpsStatuses();
  const setStatus = useSetTaskStatus();
  const done = opsIsClosed(t.category);
  async function toggle() {
    const list = statuses.data ?? [];
    const target = done
      ? list.find((s) => s.active && s.category === "aberto") ?? list.find((s) => s.active && !opsIsClosed(s.category))
      : list.find((s) => s.active && s.category === "concluido");
    if (!target) return toast.error("Não há status ativo para usar.");
    try { await setStatus.mutateAsync({ id: t.id, version: t.version, statusId: target.id }); }
    catch (err) { toast.error(errorMessage(err)); }
  }
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); void toggle(); }} disabled={setStatus.isPending || !statuses.data || Boolean(t.archived_at)}
      aria-pressed={done} aria-label={`${done ? "Reabrir" : "Concluir"} subtarefa #${t.number}`} title={done ? "Reabrir" : "Concluir"}
      className={cn("grid size-4 shrink-0 place-items-center rounded-full ring-1 transition disabled:cursor-not-allowed",
        done ? "bg-emerald-500 text-white ring-emerald-500" : "bg-white text-transparent ring-slate-300 hover:text-slate-400 hover:ring-slate-400")}>
      <Check className="size-3" aria-hidden />
    </button>
  );
}

/** Setinha da Lista: abre/fecha as subtarefas logo abaixo da tarefa. */
export function SetaSubtarefas({ task, aberto, onToggle }: { task: OpsTaskRow; aberto: boolean; onToggle: () => void }) {
  if (!task.subtasks_total) return <span className="inline-block size-6 shrink-0" aria-hidden />;
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onToggle(); }} aria-expanded={aberto}
      aria-label={`${aberto ? "Fechar" : "Abrir"} as ${task.subtasks_total} subtarefas de #${task.number}`} data-testid="ops-subtask-expand"
      className="grid size-6 shrink-0 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800">
      <ChevronRight className={cn("size-4 transition-transform", aberto && "rotate-90")} aria-hidden />
    </button>
  );
}

/** Linhas das subtarefas na tabela da Lista (mesmas colunas, recuadas). */
export function LinhasSubtarefas({ parentId, today, sectorName, onOpen }: {
  parentId: string; today: string; sectorName: (id: string) => string; onOpen: (id: string) => void;
}) {
  const { subs, loading, error } = useSubtarefasDe(parentId, true);
  if (loading) return <tr><td colSpan={6} className="py-2 pl-14 text-xs text-slate-400">Carregando subtarefas…</td></tr>;
  if (error) return <tr><td colSpan={6} className="py-2 pl-14 text-xs text-red-600">{errorMessage(error)}</td></tr>;
  if (!subs.length) return <tr><td colSpan={6} className="py-2 pl-14 text-xs text-slate-400">Nenhuma subtarefa que você possa ver.</td></tr>;
  return (
    <>
      {subs.map((s) => {
        const done = opsIsClosed(s.category);
        return (
          <tr key={s.id} className="cursor-pointer bg-slate-50/50 hover:bg-blue-50/40" onClick={() => onOpen(s.id)} data-testid="ops-subtask-row" data-done={done ? "1" : "0"}>
            <td className="py-2 pl-10 pr-4">
              <span className="flex items-center gap-2">
                <CornerDownRight className="size-3.5 shrink-0 text-slate-300" aria-hidden />
                <Bolinha t={s} />
                <button type="button" className="text-left" onClick={(e) => { e.stopPropagation(); onOpen(s.id); }}>
                  <span className="text-xs font-semibold text-slate-400">#{s.number}</span>{" "}
                  <span className={cn("font-medium", done ? "text-slate-400 line-through" : "text-slate-800")}>{s.title}</span>
                </button>
              </span>
            </td>
            <td className="px-4 py-2"><StatusPill name={s.status_name} color={s.status_color} /></td>
            <td className="px-4 py-2"><PriorityBadge priority={s.priority} /></td>
            <td className="px-4 py-2 text-slate-600">{sectorName(s.sector_id)}</td>
            <td className="px-4 py-2"><PeopleStack people={s.people} /></td>
            <td className="px-4 py-2"><DueLabel task={s} today={today} /></td>
          </tr>
        );
      })}
    </>
  );
}

/** Rodapé do cartão (Kanban, Minhas tarefas, Filas): "2/5 subtarefas" abre a minilista no próprio cartão. */
export function SubtarefasNoCartao({ task, today }: { task: OpsTaskRow; today: string }) {
  const { open: onOpen } = useOpenTask();
  const [aberto, setAberto] = useState(false);
  const { subs, loading, error } = useSubtarefasDe(task.id, aberto);
  if (!task.subtasks_total) return null;
  const all = task.subtasks_done === task.subtasks_total;
  return (
    <div className="border-t border-slate-100 px-3.5 pb-2.5 pt-1.5" onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
      <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} data-testid="ops-card-subtasks-toggle"
        aria-label={`${aberto ? "Fechar" : "Abrir"} as subtarefas de #${task.number}: ${task.subtasks_done} de ${task.subtasks_total} concluídas`}
        className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-100">
        <ChevronRight className={cn("size-3.5 transition-transform", aberto && "rotate-90")} aria-hidden />
        <ListTree className={cn("size-3.5", all ? "text-emerald-600" : "text-slate-400")} aria-hidden />
        <span className={cn(all && "text-emerald-700")}><span data-testid="ops-subtask-badge">{task.subtasks_done}/{task.subtasks_total}</span> subtarefas</span>
      </button>
      {aberto && (
        <ul className="mt-1 space-y-0.5" data-testid="ops-card-subtasks">
          {loading && <li className="text-xs text-slate-400">Carregando…</li>}
          {error && <li className="text-xs text-red-600">{errorMessage(error)}</li>}
          {!loading && !error && subs.length === 0 && <li className="text-xs text-slate-400">Nenhuma subtarefa que você possa ver.</li>}
          {subs.map((s) => {
            const done = opsIsClosed(s.category);
            const dono = s.people.find((p) => p.role === "principal");
            return (
              <li key={s.id} className="flex items-center gap-1.5 rounded-md px-1 py-1 hover:bg-slate-50" data-testid="ops-card-subtask">
                <Bolinha t={s} />
                <button type="button" onClick={() => onOpen(s.id)} className={cn("min-w-0 flex-1 truncate text-left text-xs", done ? "text-slate-400 line-through" : "text-slate-700 hover:text-blue-700")}>
                  #{s.number} {s.title}
                </button>
                {s.due_date && !done && <DueLabel task={s} today={today} />}
                {dono && <Avatar name={dono.name} className="size-5 text-[9px]" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
