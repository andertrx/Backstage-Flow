import { originLabel } from "./origin.ts";
import { OPS_PERSON_ROLE_LABELS, OPS_VISIBILITY_LABELS, opsIsClosed, opsToday } from "@backstage/shared";
import { Archive, ArchiveRestore, AtSign, CornerDownRight, CornerUpLeft, FileText, Link2, ListChecks, Paperclip, Pencil, Trash2, Upload, X } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert.tsx";
import { toast } from "@/lib/toastStore.ts";
import { Button } from "@/components/ui/button.tsx";
import { SortableList } from "@/components/ui/sortable-list.tsx";
import { Select, Textarea } from "@/components/ui/field.tsx";
import { cn } from "@/lib/cn.ts";
import { errorMessage } from "@/lib/errors.ts";
import { formatDateTime } from "@/lib/format.ts";
import type { OpsSector } from "./api.ts";
import { ACTION_LABELS, activityText } from "./activity.ts";
import { useOpenTask } from "./tasksContext.tsx";
import { RecurrencePanel } from "./Recurrence.tsx";
import { Avatar, DueLabel, StatusPill } from "./TaskBits.tsx";
import { DeleteCardButton } from "./DeleteCardButton.tsx";
import { AttributeBar, InlineDescription, InlineTitle } from "./TaskAttributes.tsx";
import { PeopleFields, peopleInputFrom, TaskFormModal } from "./TaskFormModal.tsx";
import {
  OPS_FILE_ACCEPT, type OpsDirectory, type OpsPeopleInput, type OpsStatus, type OpsTaskDetail, openAttachment, useAddAttachment, useAddComment,
  useArchiveTask, useDeleteTask, useOpsTask, useOpsTasks, useRemoveAttachment, useRemoveComment, useReorderSubtasks, useSaveTask, useSetTaskPeople, useSetTaskStatus,
  useTaskDependency,
} from "./tasksApi.ts";

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

function Section({ title, children, action, id }: { title: string; children: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <section className="scroll-mt-4 space-y-2" id={id}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Comments({ detail, directory, me }: { detail: OpsTaskDetail; directory: OpsDirectory; me: string }) {
  const [body, setBody] = useState("");
  const [mentions, setMentions] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const add = useAddComment();
  const remove = useRemoveComment();
  const people = directory.people.filter((p) => p.user_id !== me && !mentions.some((m) => m.id === p.user_id));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!body.trim()) return setError("Escreva o comentário.");
    // Só vale a menção cujo @Nome ainda está no texto.
    const still = mentions.filter((m) => body.includes(`@${m.name}`)).map((m) => m.id);
    try {
      await add.mutateAsync({ taskId: detail.task.id, body, mentions: still });
      // Só limpa se o usuário não tiver escrito outra coisa enquanto o envio não voltava.
      setBody((atual) => (atual === body ? "" : atual));
      setMentions([]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }
  async function drop(id: number) {
    setError(null);
    try { await remove.mutateAsync(id); } catch (err) { setError(errorMessage(err)); }
  }

  return (
    <Section title={`Comentários (${detail.comments.length})`}>
      <ul className="space-y-2" data-testid="ops-task-comments">
        {detail.comments.map((c) => (
          <li key={c.id} className="rounded-xl bg-slate-50 p-3">
            <div className="flex items-center gap-2">
              <Avatar name={c.author ?? "?"} />
              <span className="text-sm font-semibold text-slate-800">{c.author ?? "Pessoa removida"}</span>
              <span className="text-xs text-slate-400">{formatDateTime(c.created_at)}</span>
              {(c.author_id === me || detail.can.admin) && (
                <button type="button" className="ml-auto rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700" onClick={() => drop(c.id)}
                  aria-label="Retirar comentário"><Trash2 className="size-3.5" aria-hidden /></button>
              )}
            </div>
            <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-slate-700">{c.body}</p>
            {c.mentions.length > 0 && <p className="mt-1 text-xs text-blue-700">Mencionou: {c.mentions.join(", ")}</p>}
          </li>
        ))}
        {detail.comments.length === 0 && <li className="text-sm text-slate-400">Nenhum comentário ainda.</li>}
      </ul>
      <form onSubmit={submit} className="space-y-2">
        <Textarea aria-label="Novo comentário" className="min-h-20" value={body} maxLength={5000} onChange={(e) => setBody(e.target.value)}
          placeholder="Escreva um comentário…" />
        <div className="flex flex-wrap items-center gap-2">
          {people.length > 0 && (
            <label className="inline-flex items-center gap-1 text-xs text-slate-600">
              <AtSign className="size-3.5" aria-hidden />
              <select aria-label="Mencionar pessoa" className="rounded-lg border-0 bg-white py-1 pl-2 pr-7 text-xs ring-1 ring-inset ring-slate-300" value=""
                onChange={(e) => {
                  const p = directory.people.find((x) => x.user_id === e.target.value);
                  if (!p) return;
                  setMentions((m) => [...m, { id: p.user_id, name: p.name }]);
                  setBody((b) => `${b}${b && !b.endsWith(" ") ? " " : ""}@${p.name} `);
                }}>
                <option value="">Mencionar…</option>
                {people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}</option>)}
              </select>
            </label>
          )}
          <span className="text-xs text-slate-400">Só dá para mencionar quem pode ver esta tarefa.</span>
          <Button type="submit" className="ml-auto px-3 py-1.5 text-xs" loading={add.isPending}>Comentar</Button>
        </div>
        {error && <Alert tone="error">{error}</Alert>}
      </form>
    </Section>
  );
}

function Attachments({ detail, me }: { detail: OpsTaskDetail; me: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const add = useAddAttachment();
  const remove = useRemoveAttachment();
  async function upload(files: FileList | null) {
    setError(null);
    for (const file of Array.from(files ?? [])) {
      try { await add.mutateAsync({ taskId: detail.task.id, file }); } catch (err) { setError(`${file.name}: ${errorMessage(err)}`); break; }
    }
    if (input.current) input.current.value = "";
  }
  async function open(path: string) {
    setError(null);
    try { await openAttachment(path); } catch (err) { setError(errorMessage(err)); }
  }
  async function drop(id: string) {
    setError(null);
    try { await remove.mutateAsync(id); } catch (err) { setError(errorMessage(err)); }
  }
  return (
    <Section title={`Anexos (${detail.attachments.length})`} action={
      <>
        <input ref={input} type="file" multiple accept={OPS_FILE_ACCEPT} className="sr-only" aria-label="Escolher arquivos para anexar"
          onChange={(e) => upload(e.target.files)} data-testid="ops-attach-input" />
        <Button type="button" variant="secondary" className="px-2.5 py-1 text-xs" loading={add.isPending} onClick={() => input.current?.click()}>
          <Upload className="size-3.5" aria-hidden /> Anexar
        </Button>
      </>
    }>
      <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200" data-testid="ops-task-attachments">
        {detail.attachments.map((a) => (
          <li key={a.id} className="flex items-center gap-2 px-3 py-2">
            <FileText className="size-4 shrink-0 text-slate-400" aria-hidden />
            <button type="button" className="min-w-0 flex-1 truncate text-left text-sm font-medium text-blue-700 hover:underline" onClick={() => open(a.path)}>
              {a.name}
            </button>
            <span className="shrink-0 text-xs text-slate-400">{formatSize(a.size_bytes)} · {a.uploader ?? "—"}</span>
            {(a.uploaded_by === me || detail.can.edit) && (
              <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onClick={() => drop(a.id)}
                aria-label={`Retirar ${a.name}`}><Trash2 className="size-3.5" aria-hidden /></button>
            )}
          </li>
        ))}
        {detail.attachments.length === 0 && <li className="px-3 py-2 text-sm text-slate-400">Nenhum anexo. Até 25 MB por arquivo; abre por link temporário.</li>}
      </ul>
      {error && <Alert tone="error">{error}</Alert>}
    </Section>
  );
}

function Dependencies({ detail }: { detail: OpsTaskDetail }) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dep = useTaskDependency();
  const options = useOpsTasks({}, adding);
  const taken = new Set([detail.task.id, ...detail.depends_on.map((d) => d.id)]);
  async function change(dependsOn: string, add: boolean) {
    setError(null);
    try { await dep.mutateAsync({ id: detail.task.id, dependsOn, add }); setAdding(false); } catch (err) { setError(errorMessage(err)); }
  }
  return (
    <Section title="Dependências" action={detail.can.edit && !adding ? (
      <Button type="button" variant="ghost" className="px-2 py-1 text-xs" onClick={() => setAdding(true)}><Link2 className="size-3.5" aria-hidden /> Depende de…</Button>
    ) : undefined}>
      {detail.task.blockers > 0 && (
        <Alert tone="warning">Esta tarefa depende de {detail.task.blockers} tarefa(s) ainda aberta(s): não pode ser finalizada antes.</Alert>
      )}
      <ul className="space-y-1 text-sm">
        {detail.depends_on.map((d) => (
          <li key={d.id} className="flex items-center gap-2">
            <span className={cn("font-medium", d.done ? "text-slate-400 line-through" : "text-slate-800")}>
              #{d.number} {d.visible ? d.title : "(tarefa de outro setor)"}
            </span>
            <StatusPill name={d.status_name} color={d.status_color} />
            {detail.can.edit && (
              <button type="button" className="ml-auto rounded p-1 text-slate-400 hover:bg-slate-100" onClick={() => change(d.id, false)} aria-label={`Retirar dependência #${d.number}`}>
                <X className="size-3.5" aria-hidden />
              </button>
            )}
          </li>
        ))}
        {detail.depends_on.length === 0 && !adding && <li className="text-slate-400">Não depende de outra tarefa.</li>}
      </ul>
      {adding && (
        <div className="flex items-center gap-2">
          <Select aria-label="Tarefa da qual esta depende" value="" onChange={(e) => e.target.value && change(e.target.value, true)} disabled={dep.isPending}>
            <option value="">{options.isLoading ? "Carregando…" : "Escolha a tarefa…"}</option>
            {(options.data ?? []).filter((t) => !taken.has(t.id)).map((t) => <option key={t.id} value={t.id}>#{t.number} {t.title}</option>)}
          </Select>
          <Button type="button" variant="ghost" className="px-2 py-1 text-xs" onClick={() => setAdding(false)}>Cancelar</Button>
        </div>
      )}
      {detail.dependents.length > 0 && (
        <p className="text-xs text-slate-500">Estas esperam por ela: {detail.dependents.map((d) => `#${d.number} ${d.title}`).join(" · ")}</p>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </Section>
  );
}


/** T5.32: subtarefas (um nível). Digitar o título + Enter cria já com você de responsável; arrastar muda a ordem. */
function Subtasks({ detail, statuses, directory, me }: { detail: OpsTaskDetail; statuses: OpsStatus[]; directory: OpsDirectory; me: string }) {
  const { open } = useOpenTask();
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState(me);
  const [error, setError] = useState<string | null>(null);
  const save = useSaveTask();
  const setStatus = useSetTaskStatus();
  const reorder = useReorderSubtasks();
  const subs = detail.subtasks ?? [];
  const progress = detail.subtask_progress ?? { total: subs.length, done: subs.filter((x) => x.done).length };
  const t = detail.task;
  const locked = Boolean(t.archived_at) || !detail.can.edit;
  const byId = new Map(subs.map((x) => [x.id, x]));
  const doneStatus = statuses.find((s) => s.active && s.category === "concluido");
  const openStatus = statuses.find((s) => s.active && s.category === "aberto") ?? statuses.find((s) => s.active && !opsIsClosed(s.category));
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  async function add(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const name = title.trim();
    if (name.length < 3) return setError("Escreva o título da subtarefa (pelo menos 3 letras).");
    if (!owner) return setError("Toda subtarefa precisa de um responsável.");
    try {
      await save.mutateAsync({
        id: null, version: null,
        input: {
          title: name, description: "", client_id: t.client_id ?? "", sector_id: t.sector_id, priority: t.priority, start_date: "", due_date: "",
          effort_hours: "", visibility: t.visibility, tags: [], client_stage_id: "", mandatory: false, parent_id: t.id,
          people: { principal: owner, adicionais: [], aprovadores: [], observadores: [] },
        },
      });
      setTitle((cur) => (cur.trim() === name ? "" : cur));
    } catch (err) { setError(errorMessage(err)); }
  }
  async function toggle(id: string) {
    const x = byId.get(id);
    if (!x) return;
    setError(null);
    const target = x.done ? openStatus : doneStatus;
    if (!target) return setError("Não há status de conclusão ativo para usar.");
    try { await setStatus.mutateAsync({ id: x.id, version: x.version, statusId: target.id }); } catch (err) { setError(errorMessage(err)); }
  }
  async function move(ids: string[]) {
    setError(null);
    try { await reorder.mutateAsync({ parent: t.id, ids }); } catch (err) { setError(errorMessage(err)); }
  }
  const row = (id: string) => {
    const x = byId.get(id);
    if (!x) return null;
    return (
      <div className="flex min-w-0 flex-1 items-center gap-2" data-testid="ops-subtask">
        <input type="checkbox" checked={x.done} disabled={locked || !x.visible || setStatus.isPending} onChange={() => toggle(x.id)}
          aria-label={`${x.done ? "Reabrir" : "Concluir"} subtarefa #${x.number}`} className="size-4 shrink-0 accent-blue-600" />
        <button type="button" onClick={() => x.visible && open(x.id)} disabled={!x.visible}
          className={cn("min-w-0 flex-1 truncate text-left text-sm font-medium", x.done ? "text-slate-400 line-through" : "text-slate-800", x.visible && "hover:text-blue-700")}>
          #{x.number} {x.visible ? x.title : "(subtarefa de outro setor)"}
        </button>
        <span className="hidden shrink-0 text-xs text-slate-500 sm:inline">{x.people.find((p) => p.role === "principal")?.name ?? "Sem responsável"}</span>
        <StatusPill name={x.status_name} color={x.status_color} />
      </div>
    );
  };
  return (
    <Section title={`Subtarefas${progress.total ? ` (${progress.done}/${progress.total})` : ""}`}>
      {progress.total > 0 && (
        <div className="flex items-center gap-2" data-testid="ops-subtask-progress">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} /></div>
          <span className="text-xs font-medium text-slate-600">{progress.done} de {progress.total}</span>
        </div>
      )}
      {subs.length > 0 && !locked && (
        <SortableList items={subs.map((x) => x.id)} onReorder={move} label={(id) => `subtarefa #${byId.get(id)?.number ?? ""}`} testId="ops-subtask-list">
          {row}
        </SortableList>
      )}
      {subs.length > 0 && locked && (
        <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200" data-testid="ops-subtask-list">
          {subs.map((x) => <li key={x.id} className="px-3 py-1.5">{row(x.id)}</li>)}
        </ul>
      )}
      {subs.length === 0 && <p className="text-sm text-slate-400">Nenhuma subtarefa. Quebre esta tarefa em passos menores.</p>}
      {!locked && (
        <form onSubmit={add} className="flex flex-wrap items-center gap-2">
          <input aria-label="Título da nova subtarefa" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder="Nova subtarefa… (Enter para criar)"
            className="min-w-0 flex-1 rounded-lg border-0 bg-white px-3 py-1.5 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-blue-600" />
          <Select aria-label="Responsável da nova subtarefa" className="w-auto py-1.5" value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">Responsável…</option>
            {directory.people.map((p) => <option key={p.user_id} value={p.user_id}>{p.name}{p.user_id === me ? " (eu)" : ""}</option>)}
          </Select>
          <Button type="submit" className="px-3 py-1.5 text-xs" loading={save.isPending}><ListChecks className="size-3.5" aria-hidden /> Adicionar</Button>
        </form>
      )}
      {t.archived_at == null && progress.total > progress.done && (
        <p className="text-xs text-slate-500">A tarefa principal só pode ser finalizada quando todas as subtarefas estiverem concluídas.</p>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </Section>
  );
}

/** T5.32: transformar esta tarefa em subtarefa de outra, ou promover a subtarefa a tarefa. */
function ParentControl({ detail }: { detail: OpsTaskDetail }) {
  const t = detail.task;
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = useSaveTask();
  const options = useOpsTasks({ top_only: true }, picking);
  const hasSubs = (detail.subtasks ?? []).length > 0;
  if (t.archived_at || !detail.can.edit || (!detail.parent && hasSubs)) return null;
  async function move(parentId: string) {
    setError(null);
    try {
      await save.mutateAsync({ id: t.id, version: t.version, input: {
        title: t.title, description: t.description ?? "", client_id: t.client_id ?? "", sector_id: t.sector_id, priority: t.priority, start_date: t.start_date ?? "",
        due_date: t.due_date ?? "", effort_hours: t.effort_hours != null ? String(t.effort_hours) : "", visibility: t.visibility, tags: detail.tags,
        client_stage_id: t.client_stage_id ?? "", mandatory: t.mandatory, parent_id: parentId,
      } });
      setPicking(false);
    } catch (err) { setError(errorMessage(err)); }
  }
  return (
    <div className="space-y-2">
      {detail.parent ? (
        <Button type="button" variant="ghost" className="px-2 py-1 text-xs" loading={save.isPending} onClick={() => move("")}>
          <CornerUpLeft className="size-3.5" aria-hidden /> Promover a tarefa
        </Button>
      ) : !picking ? (
        <Button type="button" variant="ghost" className="px-2 py-1 text-xs" onClick={() => setPicking(true)}>
          <CornerDownRight className="size-3.5" aria-hidden /> Transformar em subtarefa…
        </Button>
      ) : (
        <div className="flex items-center gap-2">
          <Select aria-label="Tarefa principal da qual esta vai ser subtarefa" value="" disabled={save.isPending} onChange={(e) => e.target.value && move(e.target.value)}>
            <option value="">{options.isLoading ? "Carregando…" : "Escolha a tarefa principal…"}</option>
            {(options.data ?? []).filter((x) => x.id !== t.id && !x.archived_at).map((x) => <option key={x.id} value={x.id}>#{x.number} {x.title}</option>)}
          </Select>
          <Button type="button" variant="ghost" className="px-2 py-1 text-xs" onClick={() => setPicking(false)}>Cancelar</Button>
        </div>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}

function People({ detail, directory, me }: { detail: OpsTaskDetail; directory: OpsDirectory; me: string }) {
  const [editing, setEditing] = useState<OpsPeopleInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const set = useSetTaskPeople();
  async function save() {
    if (!editing) return;
    setError(null);
    if (!editing.principal) return setError("Toda tarefa precisa de um responsável. Escolha o responsável principal.");
    try { await set.mutateAsync({ id: detail.task.id, version: detail.task.version, people: editing }); setEditing(null); } catch (err) { setError(errorMessage(err)); }
  }
  return (
    <Section title="Pessoas" id="ops-task-pessoas" action={detail.can.assign && !editing && !detail.task.archived_at ? (
      <Button type="button" variant="ghost" className="px-2 py-1 text-xs" onClick={() => setEditing(peopleInputFrom(detail.people))}>
        <Pencil className="size-3.5" aria-hidden /> Mudar
      </Button>
    ) : undefined}>
      {editing ? (
        <div className="space-y-3 rounded-xl bg-slate-50 p-3">
          <PeopleFields value={editing} onChange={setEditing} people={directory.people} me={me} canAssign />
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" className="px-3 py-1.5 text-xs" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button type="button" className="px-3 py-1.5 text-xs" loading={set.isPending} onClick={save}>Salvar pessoas</Button>
          </div>
        </div>
      ) : (
        <ul className="space-y-1.5" data-testid="ops-task-people">
          {detail.people.map((p) => (
            <li key={`${p.role}-${p.user_id}`} className="flex items-center gap-2 text-sm">
              <Avatar name={p.name} />
              <span className="font-medium text-slate-800">{p.name}</span>
              <span className="text-xs text-slate-500">{OPS_PERSON_ROLE_LABELS[p.role]}</span>
            </li>
          ))}
          {!detail.people.some((p) => p.role === "principal") && (
            <li className="text-sm font-medium text-red-600" data-testid="ops-task-no-principal">Sem responsável: defina um em "Mudar" para poder editar e mexer no status.</li>
          )}
        </ul>
      )}
    </Section>
  );
}

/** Detalhe da tarefa (painel lateral). O endereço guarda a tarefa aberta (?tarefa=…). */
export function TaskDetail({ id, sectors, statuses, directory, me, onClose }: {
  id: string;
  sectors: OpsSector[];
  statuses: OpsStatus[];
  directory: OpsDirectory;
  me: string;
  onClose: () => void;
}) {
  const q = useOpsTask(id);
  const { open: openTask } = useOpenTask();
  const archive = useArchiveTask();
  const del = useDeleteTask();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = opsToday();
  const statusName = useMemo(() => {
    const m = new Map(statuses.map((s) => [s.id, s.name]));
    return (sid: string) => m.get(sid) ?? sid;
  }, [statuses]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !editing && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, editing]);

  const d = q.data;
  const t = d?.task;

  async function toggleArchive() {
    if (!t) return;
    setError(null);
    try { await archive.mutateAsync({ id: t.id, archived: !t.archived_at }); } catch (err) { setError(errorMessage(err)); }
  }

  const iconBtn = "rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-blue-500";
  async function copyLink() {
    try { await navigator.clipboard.writeText(window.location.href); toast.success("Link da tarefa copiado."); }
    catch { toast.error("Não conseguimos copiar. Copie o endereço da barra do navegador."); }
  }
  const canEditHere = Boolean(t && d?.can.edit && !t.archived_at);

  return (
    <div className="fixed inset-0 z-40 flex items-stretch justify-center bg-slate-900/40 backdrop-blur-[1px] sm:items-center sm:p-4 lg:p-6" onMouseDown={onClose}>
      <aside role="dialog" aria-modal="true" aria-label={t ? `Tarefa #${t.number}` : "Tarefa"} data-testid="ops-task-detail"
        style={{ maxHeight: "100dvh" }}
        className="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl sm:h-[min(92dvh,920px)] sm:max-w-6xl sm:rounded-2xl" onMouseDown={(e) => e.stopPropagation()}>
        {/* Etapa 62.1 — cabeçalho no estilo ClickUp: caminho, número e ações em ícones (o título fica livre, sem espremer). */}
        <header className="flex items-center gap-2 border-b border-slate-200 px-4 py-2.5 sm:px-5">
          <nav aria-label="Caminho da tarefa" className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-slate-500">
            <span className="truncate font-medium text-slate-600">{t ? t.client_name ?? "Tarefa interna" : " "}</span>
            {d?.parent && (
              <>
                <span aria-hidden>›</span>
                <button type="button" data-testid="ops-task-parent" disabled={!d.parent.visible} onClick={() => d.parent && openTask(d.parent.id)}
                  className="inline-flex min-w-0 items-center gap-1 font-medium text-blue-700 hover:underline">
                  <CornerDownRight className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">parte de #{d.parent.number} {d.parent.visible ? d.parent.title : "(tarefa de outro setor)"}</span>
                </button>
              </>
            )}
            <span aria-hidden>›</span>
            <span className="shrink-0 font-semibold text-slate-400">{t ? `#${t.number}` : " "}{t?.archived_at ? " · arquivada" : ""}{d?.parent ? " · subtarefa" : ""}</span>
          </nav>
          {t && (
            <button type="button" className={iconBtn} onClick={() => void copyLink()} aria-label="Copiar link" title="Copiar link da tarefa"><Link2 className="size-4" aria-hidden /></button>
          )}
          {t && canEditHere && (
            <button type="button" className={iconBtn} onClick={() => setEditing(true)} aria-label="Editar todos os campos" title="Editar todos os campos"><Pencil className="size-4" aria-hidden /></button>
          )}
          {t && d.can.archive && (
            <button type="button" className={iconBtn} disabled={archive.isPending} onClick={toggleArchive}
              aria-label={t.archived_at ? "Desarquivar" : "Arquivar"} title={t.archived_at ? "Desarquivar" : "Arquivar"}>
              {t.archived_at ? <ArchiveRestore className="size-4" aria-hidden /> : <Archive className="size-4" aria-hidden />}
            </button>
          )}
          {t && d.can.delete && <DeleteCardButton compact what="tarefa" label={`#${t.number} ${t.title}`} onDelete={() => del.mutateAsync(t.id)} onDone={onClose} />}
          <span className="mx-1 h-5 w-px bg-slate-200" aria-hidden />
          <button type="button" onClick={onClose} className={iconBtn} aria-label="Fechar tarefa"><X className="size-5" /></button>
        </header>

        {q.error && <div className="p-5"><Alert tone="error">{errorMessage(q.error)}</Alert></div>}
        {q.isLoading && <div className="m-5 h-40 animate-pulse rounded-xl bg-slate-100" aria-label="Carregando" />}
        {d && t && (
          <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:overflow-hidden">
            {/* Coluna principal: título, atributos, descrição, subtarefas e o resto do trabalho */}
            <div className="space-y-6 px-4 py-5 sm:px-6 lg:overflow-y-auto" data-testid="ops-task-main">
              <div className="space-y-3">
                <InlineTitle detail={d} canEdit={canEditHere} onError={setError} />
                {error && <Alert tone="error">{error}</Alert>}
                <AttributeBar detail={d} statuses={statuses} sectors={sectors} today={today} onError={setError}
                  onPeople={() => document.getElementById("ops-task-pessoas")?.scrollIntoView({ behavior: "smooth", block: "start" })} />
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <DueLabel task={t} today={today} />
                  {opsIsClosed(t.category) && t.completed_at && <span className="text-emerald-700">Concluída em {formatDateTime(t.completed_at)}</span>}
                </div>
              </div>

              <InlineDescription detail={d} canEdit={canEditHere} onError={setError} />

              <dl className="grid gap-x-6 gap-y-3 rounded-2xl bg-slate-50/70 p-4 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-slate-500">Cliente</dt><dd className="font-medium text-slate-800">{t.client_name ?? "Tarefa interna"}</dd></div>
                <div><dt className="text-xs text-slate-500">Esforço estimado</dt><dd className="text-slate-800">{t.effort_hours != null ? `${String(t.effort_hours).replace(".", ",")} h` : "—"}</dd></div>
                {d.stage_name && (
                  <div><dt className="text-xs text-slate-500">Etapa do onboarding</dt>
                    <dd className="text-slate-800">{d.stage_name}{t.mandatory ? " · obrigatória para avançar" : " · opcional"}</dd></div>
                )}
                <div><dt className="text-xs text-slate-500">Quem vê</dt><dd className="text-slate-800">{OPS_VISIBILITY_LABELS[t.visibility]}</dd></div>
                <div><dt className="text-xs text-slate-500">Criada por</dt><dd className="text-slate-800">{t.created_by_name ?? "—"} · {formatDateTime(t.created_at)}</dd></div>
                {d.tags.length > 0 && (
                  <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Etiquetas</dt>
                    <dd className="mt-1 flex flex-wrap gap-1">{d.tags.map((g) => <span key={g} className="rounded bg-white px-1.5 py-0.5 text-xs text-slate-600 ring-1 ring-slate-200">{g}</span>)}</dd>
                  </div>
                )}
              </dl>
              <RecurrencePanel kind="tarefa" id={t.id} blocked={Boolean(t.archived_at)} permission="ops.tasks.create" />

              {d.demand && (
                <Section title={`Demanda #${d.demand.number}: ${d.demand.title}`}>
                  <ul className="space-y-1 text-sm" data-testid="ops-task-demand">
                    {d.demand.tasks.map((x) => (
                      <li key={x.id} className="flex items-center gap-2">
                        <span className={cn("font-medium", x.done ? "text-slate-400 line-through" : "text-slate-800", x.id === t.id && "text-blue-700")}>
                          #{x.number} {x.visible ? x.title : "(tarefa de outro setor)"}
                        </span>
                        <span className="text-xs text-slate-500">{sectors.find((s) => s.id === x.sector_id)?.name}</span>
                        <StatusPill name={x.status_name} color={x.status_color} />
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
              {!d.parent && <Subtasks detail={d} statuses={statuses} directory={directory} me={me} />}
              <ParentControl detail={d} />
              <People detail={d} directory={directory} me={me} />
              <Dependencies detail={d} />
              <Attachments detail={d} me={me} />
            </div>

            {/* Coluna da conversa: comentários e histórico (no celular, vem depois) */}
            <div className="space-y-6 border-t border-slate-200 bg-slate-50/60 px-4 py-5 sm:px-6 lg:overflow-y-auto lg:border-l lg:border-t-0 lg:px-5" data-testid="ops-task-side">
              <Comments detail={d} directory={directory} me={me} />
              <Section title="Histórico">
                <ol className="space-y-2 border-l-2 border-slate-200 pl-4" data-testid="ops-task-history">
                  {d.activity.map((a) => (
                    <li key={a.id} className="text-sm">
                      <span className="font-medium text-slate-800">{ACTION_LABELS[a.action] ?? a.action}</span>
                      {activityText(a, { status: statusName }) && <span className="text-slate-600"> · {activityText(a, { status: statusName })}</span>}
                      <p className="text-xs text-slate-400">
                        {originLabel(a.origin, a.actor)} · {formatDateTime(a.created_at)}
                      </p>
                    </li>
                  ))}
                </ol>
              </Section>
              <p className="flex items-center gap-1 text-xs text-slate-400"><Paperclip className="size-3" aria-hidden /> Nada é apagado: comentários e anexos retirados ficam no histórico.</p>
            </div>
          </div>
        )}
      </aside>
      {editing && d && (
        <div onMouseDown={(e) => e.stopPropagation()}>
          <TaskFormModal detail={d} sectors={sectors} statuses={statuses} directory={directory} me={me} mySector={null}
            canAssign={d.can.assign} canChangeSector={d.can.sector} onClose={() => setEditing(false)} />
        </div>
      )}
    </div>
  );
}
