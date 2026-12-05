import { OPS_PRIORITIES, OPS_PRIORITY_LABELS, type OpsPriority, opsIsClosed, opsToday } from "@backstage/shared";
import { CalendarDays, Check, CircleDashed, Eye, EyeOff, Flag, Pencil, Plus } from "lucide-react";
import { type ClipboardEvent, type FormEvent, type KeyboardEvent, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert.tsx";
import { SortableList } from "@/components/ui/sortable-list.tsx";
import { cn } from "@/lib/cn.ts";
import { errorMessage } from "@/lib/errors.ts";
import { toast } from "@/lib/toastStore.ts";
import { useOpenTask } from "./tasksContext.tsx";
import { Avatar } from "./TaskBits.tsx";
import { peopleInputFrom } from "./TaskFormModal.tsx";
import {
  type OpsDirectory, type OpsStatus, type OpsSubtask, type OpsTaskDetail, usePatchTask, useReorderSubtasks, useSaveTask, useSetTaskPeople, useSetTaskStatus,
} from "./tasksApi.ts";

/**
 * Etapa 62.2 — subtarefas no estilo ClickUp: uma tabelinha com colunas (status, nome, responsável, prazo, prioridade),
 * tudo editável na própria linha; a linha "+ Adicionar subtarefa" fica sempre pronta (Enter cria e já deixa a próxima);
 * colar várias linhas cria várias. Um nível só (decisão da T5.32). Toda mudança passa pelas regras do banco e vai para o histórico.
 */

const PRIORITY_FLAG: Record<OpsPriority, string> = { baixa: "text-slate-400", media: "text-sky-500", alta: "text-amber-500", urgente: "text-red-500" };
const cell = "h-7 max-w-full rounded-md border-0 bg-transparent py-0.5 text-xs font-medium text-slate-700 ring-1 ring-inset ring-transparent hover:bg-white hover:ring-slate-200 focus:ring-2 focus:ring-blue-600 disabled:cursor-not-allowed disabled:opacity-60";
const COLS = "sm:grid-cols-[1.5rem_minmax(0,1fr)_2.25rem_5.75rem_2.25rem_8rem]";
/** Campo nativo invisível por cima do valor compacto: um clique abre a escolha (acessível pelo rótulo). */
const overlay = "absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed";

export function Subtarefas({ detail, statuses, directory, me }: { detail: OpsTaskDetail; statuses: OpsStatus[]; directory: OpsDirectory; me: string }) {
  const t = detail.task;
  const subs = detail.subtasks ?? [];
  const progress = detail.subtask_progress ?? { total: subs.length, done: subs.filter((x) => x.done).length };
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const locked = Boolean(t.archived_at) || !detail.can.edit;
  const [hideDone, setHideDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reorder = useReorderSubtasks();
  const shown = hideDone ? subs.filter((x) => !x.done) : subs;
  const byId = useMemo(() => new Map(subs.map((x) => [x.id, x])), [subs]);
  const today = opsToday();
  const parentOwner = detail.people.find((p) => p.role === "principal")?.user_id ?? me;

  async function move(ids: string[]) {
    setError(null);
    try { await reorder.mutateAsync({ parent: t.id, ids }); } catch (err) { setError(errorMessage(err)); }
  }
  const row = (id: string) => {
    const x = byId.get(id);
    return x ? <Linha x={x} statuses={statuses} directory={directory} locked={locked} canAssign={detail.can.assign} today={today} onError={setError} /> : null;
  };

  return (
    <section className="space-y-2" aria-labelledby="subtarefas-titulo" data-testid="ops-subtasks">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 id="subtarefas-titulo" className="text-xs font-bold uppercase tracking-wide text-slate-500">
          Subtarefas{progress.total ? ` (${progress.done}/${progress.total})` : ""}
        </h3>
        {progress.total > 0 && (
          <div className="flex min-w-32 flex-1 items-center gap-2" data-testid="ops-subtask-progress">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Subtarefas concluídas">
              <div className={cn("h-full rounded-full transition-all", pct === 100 ? "bg-emerald-500" : "bg-blue-600")} style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs font-medium tabular-nums text-slate-600">{progress.done} de {progress.total}</span>
          </div>
        )}
        {progress.done > 0 && (
          <button type="button" onClick={() => setHideDone((v) => !v)} aria-pressed={hideDone} data-testid="ops-subtask-hide-done"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100">
            {hideDone ? <Eye className="size-3.5" aria-hidden /> : <EyeOff className="size-3.5" aria-hidden />}
            {hideDone ? "Mostrar concluídas" : "Esconder concluídas"}
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-xl ring-1 ring-slate-200">
        {/* Cabeçalho das colunas (só no computador) */}
        {subs.length > 0 && (
          <div className={cn("hidden items-center gap-2 border-b border-slate-200 bg-slate-50 py-1.5 pl-9 pr-2 text-[11px] font-medium uppercase tracking-wide text-slate-500 sm:grid", COLS)} aria-hidden data-testid="ops-subtask-cols">
            <span /><span>Nome</span><span title="Responsável">Quem</span><span>Prazo</span><span title="Prioridade">Prior.</span><span>Status</span>
          </div>
        )}
        {shown.length > 0 && !locked && !hideDone && (
          <SortableList items={shown.map((x) => x.id)} onReorder={move} label={(id) => `subtarefa #${byId.get(id)?.number ?? ""}`} testId="ops-subtask-list">
            {row}
          </SortableList>
        )}
        {shown.length > 0 && (locked || hideDone) && (
          <ul className="divide-y divide-slate-100" data-testid="ops-subtask-list">
            {shown.map((x) => <li key={x.id} className="flex items-center gap-2 bg-white py-1.5 pl-9 pr-2">{row(x.id)}</li>)}
          </ul>
        )}
        {subs.length === 0 && <p className="px-3 py-3 text-sm text-slate-400">Nenhuma subtarefa. Quebre esta tarefa em passos menores.</p>}
        {subs.length > 0 && shown.length === 0 && <p className="px-3 py-3 text-sm text-slate-400">Todas as subtarefas estão concluídas.</p>}
        {!locked && <NovaSubtarefa detail={detail} directory={directory} me={me} defaultOwner={parentOwner} onError={setError} />}
      </div>
      {t.archived_at == null && progress.total > progress.done && (
        <p className="text-xs text-slate-500">A tarefa principal só pode ser finalizada quando todas as subtarefas estiverem concluídas.</p>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </section>
  );
}

/** Uma linha: bolinha de status, nome (abre), responsável, prazo, prioridade e status — tudo editável ali mesmo. */
function Linha({ x, statuses, directory, locked, canAssign, today, onError }: {
  x: OpsSubtask; statuses: OpsStatus[]; directory: OpsDirectory; locked: boolean; canAssign: boolean; today: string; onError: (m: string | null) => void;
}) {
  const { open } = useOpenTask();
  const setStatus = useSetTaskStatus();
  const patch = usePatchTask();
  const setPeople = useSetTaskPeople();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(x.title ?? "");
  const editable = !locked && x.visible;
  const busy = setStatus.isPending || patch.isPending || setPeople.isPending;
  const doneStatus = statuses.find((s) => s.active && s.category === "concluido");
  const openStatus = statuses.find((s) => s.active && s.category === "aberto") ?? statuses.find((s) => s.active && !opsIsClosed(s.category));
  const owner = x.people.find((p) => p.role === "principal");
  const late = Boolean(x.due_date && x.due_date < today && !x.done);

  async function run(fn: () => Promise<unknown>) {
    onError(null);
    try { await fn(); } catch (err) { onError(errorMessage(err)); }
  }
  const toggle = () => {
    const target = x.done ? openStatus : doneStatus;
    if (!target) return onError("Não há status de conclusão ativo para usar.");
    void run(() => setStatus.mutateAsync({ id: x.id, version: x.version, statusId: target.id }));
  };
  const rename = () => {
    const v = name.trim();
    setRenaming(false);
    if (v === (x.title ?? "")) return;
    if (v.length < 3) { setName(x.title ?? ""); return onError("Escreva o título da subtarefa (pelo menos 3 letras)."); }
    void run(() => patch.mutateAsync({ id: x.id, version: x.version, patch: { title: v } }));
  };
  const onRenameKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); rename(); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setName(x.title ?? ""); setRenaming(false); }
  };

  return (
    <div className={cn("grid min-w-0 flex-1 grid-cols-[1.5rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1", COLS)} data-testid="ops-subtask" data-done={x.done ? "1" : "0"}>
      {/* Bolinha de status: um clique conclui ou reabre */}
      <button type="button" onClick={toggle} disabled={!editable || busy} aria-pressed={x.done}
        aria-label={`${x.done ? "Reabrir" : "Concluir"} subtarefa #${x.number}`} title={x.done ? "Reabrir" : "Concluir"}
        className={cn("grid size-5 place-items-center rounded-full ring-1 transition disabled:cursor-not-allowed",
          x.done ? "bg-emerald-500 text-white ring-emerald-500" : "bg-white text-transparent ring-slate-300 hover:text-slate-400 hover:ring-slate-400")}>
        <Check className="size-3.5" aria-hidden />
      </button>

      {/* Nome: clique abre a subtarefa; lápis renomeia ali mesmo */}
      <div className="flex min-w-0 items-center gap-1">
        {renaming ? (
          <input value={name} autoFocus maxLength={200} onChange={(e) => setName(e.target.value)} onKeyDown={onRenameKey} onBlur={rename}
            aria-label={`Novo título da subtarefa #${x.number}`} data-testid="ops-subtask-rename"
            className="h-7 min-w-0 flex-1 rounded-md border-0 px-2 text-sm ring-2 ring-blue-500 focus:outline-none" />
        ) : (
          <>
            <button type="button" onClick={() => x.visible && open(x.id)} disabled={!x.visible}
              className={cn("min-w-0 truncate text-left text-sm font-medium", x.done ? "text-slate-400 line-through" : "text-slate-800", x.visible && "hover:text-blue-700")}>
              <span className="text-xs font-semibold text-slate-400">#{x.number}</span>{" "}{x.visible ? x.title : "(subtarefa de outro setor)"}
            </button>
            {editable && (
              <button type="button" onClick={() => { setName(x.title ?? ""); setRenaming(true); }} aria-label={`Renomear subtarefa #${x.number}`}
                className="shrink-0 rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-600 focus-visible:text-slate-600"><Pencil className="size-3" aria-hidden /></button>
            )}
          </>
        )}
      </div>

      {/* No celular, os atributos vão para a segunda linha, embaixo do nome */}
      <div className="col-span-2 col-start-1 flex flex-wrap items-center gap-2 pl-7 sm:contents">
        {/* Responsável: só a foto; um clique abre a lista */}
        <div className="relative grid size-7 place-items-center rounded-full hover:ring-2 hover:ring-slate-200" title={owner ? `Responsável: ${owner.name}` : "Sem responsável"}>
          {owner ? <Avatar name={owner.name} /> : <CircleDashed className="size-5 text-red-400" aria-hidden />}
          {editable && canAssign ? (
            <select aria-label={`Responsável da subtarefa #${x.number}`} value={owner?.user_id ?? ""} disabled={busy} className={overlay}
              onChange={(e) => e.target.value && void run(() => setPeople.mutateAsync({ id: x.id, version: x.version, people: { ...peopleInputFrom(x.people), principal: e.target.value } }))}>
              {!owner && <option value="">Sem responsável</option>}
              {directory.people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
            </select>
          ) : <span className="sr-only">{owner?.name ?? "Sem responsável"}</span>}
        </div>
        {/* Prazo: data curta; um clique abre o calendário */}
        <div className={cn("relative inline-flex h-7 w-fit items-center gap-1 rounded-md px-1.5 text-xs font-medium hover:bg-white hover:ring-1 hover:ring-slate-200",
          late ? "text-red-600" : x.due_date ? "text-slate-700" : "text-slate-400")}>
          <CalendarDays className="size-3.5 shrink-0" aria-hidden />
          <span>{x.due_date ? x.due_date.split("-").reverse().slice(0, 2).join("/") + (x.due_date.slice(0, 4) !== today.slice(0, 4) ? `/${x.due_date.slice(2, 4)}` : "") : "Prazo"}</span>
          {editable && (
            <input type="date" aria-label={`Prazo da subtarefa #${x.number}`} value={x.due_date ?? ""} disabled={busy} data-testid="ops-subtask-due" className={overlay}
              onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* navegador sem showPicker: abre pelo teclado */ } }}
              onChange={(e) => void run(() => patch.mutateAsync({ id: x.id, version: x.version, patch: { due_date: e.target.value } }))} />
          )}
        </div>
        {/* Prioridade: só a bandeirinha colorida; um clique abre a lista */}
        <div className="relative grid size-7 place-items-center rounded-md hover:bg-white hover:ring-1 hover:ring-slate-200" title={`Prioridade: ${OPS_PRIORITY_LABELS[x.priority]}`}>
          <Flag className={cn("size-4", PRIORITY_FLAG[x.priority])} fill="currentColor" fillOpacity={x.priority === "baixa" ? 0 : 0.2} aria-hidden />
          {editable ? (
            <select aria-label={`Prioridade da subtarefa #${x.number}`} value={x.priority} disabled={busy} data-testid="ops-subtask-priority" className={overlay}
              onChange={(e) => void run(() => patch.mutateAsync({ id: x.id, version: x.version, patch: { priority: e.target.value as OpsPriority } }))}>
              {OPS_PRIORITIES.map((p) => <option key={p} value={p}>{OPS_PRIORITY_LABELS[p]}</option>)}
            </select>
          ) : <span className="sr-only">{OPS_PRIORITY_LABELS[x.priority]}</span>}
        </div>
        {/* Status */}
        {editable ? (
          <select aria-label={`Status da subtarefa #${x.number}`} value={x.status_id} disabled={busy} data-testid="ops-subtask-status"
            className={cn(cell, "w-full max-w-[8rem] rounded-full pl-2 pr-6 font-semibold")} style={{ background: `${x.status_color}24` }}
            onChange={(e) => void run(() => setStatus.mutateAsync({ id: x.id, version: x.version, statusId: e.target.value }))}>
            {statuses.filter((s) => s.active || s.id === x.status_id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        ) : (
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold text-slate-800" style={{ background: `${x.status_color}24` }}>
            <span className="size-2 rounded-full" style={{ background: x.status_color }} aria-hidden />{x.status_name}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Linha "+ Adicionar subtarefa": Enter cria e o campo fica pronto para a próxima; Esc limpa.
 * Colar várias linhas cria uma subtarefa por linha. O responsável já vem o da tarefa principal (dá para trocar).
 */
function NovaSubtarefa({ detail, directory, me, defaultOwner, onError }: {
  detail: OpsTaskDetail; directory: OpsDirectory; me: string; defaultOwner: string; onError: (m: string | null) => void;
}) {
  const t = detail.task;
  const save = useSaveTask();
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState(defaultOwner);
  const [criando, setCriando] = useState(0);
  const ref = useRef<HTMLInputElement>(null);

  const criar = (name: string) => save.mutateAsync({
    id: null, version: null,
    input: {
      title: name, description: "", client_id: t.client_id ?? "", sector_id: t.sector_id, priority: t.priority, start_date: "", due_date: "",
      effort_hours: "", visibility: t.visibility, tags: [], client_stage_id: "", mandatory: false, parent_id: t.id,
      people: { principal: owner, adicionais: [], aprovadores: [], observadores: [] },
    },
  });

  async function add(e: FormEvent) {
    e.preventDefault();
    onError(null);
    const name = title.trim();
    if (!name) return;
    if (name.length < 3) return onError("Escreva o título da subtarefa (pelo menos 3 letras).");
    if (!owner) return onError("Toda subtarefa precisa de um responsável.");
    try {
      await criar(name);
      setTitle((cur) => (cur.trim() === name ? "" : cur));
      ref.current?.focus();
    } catch (err) { onError(errorMessage(err)); }
  }

  async function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const lines = e.clipboardData.getData("text").split(/\r?\n/).map((l) => l.replace(/^\s*[-*•\d.)]+\s+/, "").trim()).filter(Boolean);
    if (lines.length < 2) return; // uma linha só: cola normal no campo
    e.preventDefault();
    onError(null);
    if (!owner) return onError("Toda subtarefa precisa de um responsável.");
    const validas = lines.filter((l) => l.length >= 3).slice(0, 50);
    const curtas = lines.length - validas.length;
    let falhas = 0;
    setCriando(validas.length);
    for (const l of validas) {
      try { await criar(l.slice(0, 200)); } catch { falhas += 1; }
    }
    setCriando(0);
    const ok = validas.length - falhas;
    if (ok) toast.success(`${ok} ${ok === 1 ? "subtarefa criada" : "subtarefas criadas"}.`);
    if (falhas || curtas) onError(`${falhas ? `${falhas} não puderam ser criadas. ` : ""}${curtas ? `${curtas} linha(s) com menos de 3 letras ficaram de fora.` : ""}`.trim());
    ref.current?.focus();
  }

  return (
    <form onSubmit={add} className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-2 py-1.5" data-testid="ops-subtask-new">
      <Plus className="ml-1 size-4 shrink-0 text-slate-400" aria-hidden />
      <input ref={ref} aria-label="Título da nova subtarefa" value={title} maxLength={200} disabled={criando > 0}
        onChange={(e) => setTitle(e.target.value)} onPaste={(e) => void onPaste(e)}
        onKeyDown={(e) => { if (e.key === "Escape" && title) { e.preventDefault(); e.stopPropagation(); setTitle(""); } }}
        placeholder={criando ? `Criando ${criando} subtarefas…` : "Adicionar subtarefa… (Enter cria, colar várias linhas cria várias)"}
        className="h-8 min-w-[10rem] flex-1 border-0 bg-transparent px-1 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-0" />
      <select aria-label="Responsável da nova subtarefa" value={owner} onChange={(e) => setOwner(e.target.value)}
        className="h-8 max-w-[11rem] rounded-md border-0 bg-white py-0.5 pl-2 pr-7 text-xs text-slate-700 ring-1 ring-inset ring-slate-200 focus:ring-2 focus:ring-blue-600">
        <option value="">Responsável…</option>
        {directory.people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}{p.user_id === me ? " (eu)" : ""}</option>)}
      </select>
      <button type="submit" disabled={save.isPending || !title.trim()} className="h-8 rounded-md bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40">
        Adicionar
      </button>
    </form>
  );
}
