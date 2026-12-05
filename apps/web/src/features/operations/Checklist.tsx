import { Check, ListChecks, Plus, X } from "lucide-react";
import { type ClipboardEvent, type FormEvent, type KeyboardEvent, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert.tsx";
import { SortableList } from "@/components/ui/sortable-list.tsx";
import { cn } from "@/lib/cn.ts";
import { errorMessage } from "@/lib/errors.ts";
import { toast } from "@/lib/toastStore.ts";
import {
  type OpsChecklistItem, type OpsTaskDetail, useChecklist, useChecklistAdd, useChecklistArchive, useChecklistMark, useChecklistRename, useChecklistReorder,
} from "./tasksApi.ts";

/**
 * Etapa 62.4 — checklist dentro da tarefa, estilo ClickUp: passos pequenos, sem responsável e sem prazo.
 * Marcar/desmarcar é na hora; Enter inclui e deixa o campo pronto; colar várias linhas inclui várias; clique no texto renomeia;
 * "x" tira o item (fica guardado no histórico, nada é apagado). Não impede finalizar a tarefa: só mostra o progresso.
 */
export function Checklist({ detail }: { detail: OpsTaskDetail }) {
  const t = detail.task;
  const q = useChecklist(t.id);
  const itens = q.data ?? [];
  const archived = Boolean(t.archived_at);
  const podeEditar = detail.can.edit && !archived;
  const podeMarcar = (detail.can.move || detail.can.edit) && !archived;
  const [erro, setErro] = useState<string | null>(null);
  const reorder = useChecklistReorder();
  const feitos = itens.filter((i) => i.feito).length;
  const pct = itens.length ? Math.round((feitos / itens.length) * 100) : 0;
  const byId = new Map(itens.map((i) => [i.id, i]));

  if (q.isPending) return null;
  if (!itens.length && !podeEditar) return null; // quem só vê não precisa de uma seção vazia

  async function mover(ids: string[]) {
    setErro(null);
    try { await reorder.mutateAsync({ taskId: t.id, ids }); } catch (err) { setErro(errorMessage(err)); }
  }
  const linha = (id: string) => {
    const i = byId.get(id);
    return i ? <Item item={i} taskId={t.id} podeMarcar={podeMarcar} podeEditar={podeEditar} onErro={setErro} /> : null;
  };

  return (
    <section className="space-y-2" aria-labelledby="checklist-titulo" data-testid="ops-checklist">
      <div className="flex items-center gap-3">
        <h3 id="checklist-titulo" className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
          <ListChecks className="size-3.5" aria-hidden /> Checklist{itens.length ? ` (${feitos}/${itens.length})` : ""}
        </h3>
        {itens.length > 0 && (
          <div className="flex flex-1 items-center gap-2" data-testid="ops-checklist-progress">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Itens da checklist feitos">
              <div className={cn("h-full rounded-full transition-all", pct === 100 ? "bg-emerald-500" : "bg-blue-600")} style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs font-medium tabular-nums text-slate-600">{pct}%</span>
          </div>
        )}
      </div>
      <div className="overflow-hidden rounded-xl ring-1 ring-slate-200">
        {itens.length > 0 && podeEditar && (
          <SortableList items={itens.map((i) => i.id)} onReorder={mover} label={(id) => `item ${byId.get(id)?.texto ?? ""}`} testId="ops-checklist-list">{linha}</SortableList>
        )}
        {itens.length > 0 && !podeEditar && (
          <ul className="divide-y divide-slate-100" data-testid="ops-checklist-list">
            {itens.map((i) => <li key={i.id} className="flex items-center gap-2 bg-white py-1.5 pl-3 pr-2">{linha(i.id)}</li>)}
          </ul>
        )}
        {podeEditar && <NovoItem taskId={t.id} onErro={setErro} vazio={!itens.length} />}
      </div>
      {erro && <Alert tone="error">{erro}</Alert>}
    </section>
  );
}

function Item({ item, taskId, podeMarcar, podeEditar, onErro }: {
  item: OpsChecklistItem; taskId: string; podeMarcar: boolean; podeEditar: boolean; onErro: (m: string | null) => void;
}) {
  const marcar = useChecklistMark();
  const renomear = useChecklistRename();
  const tirar = useChecklistArchive();
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(item.texto);

  async function run(fn: () => Promise<unknown>) {
    onErro(null);
    try { await fn(); } catch (err) { onErro(errorMessage(err)); }
  }
  const salvar = () => {
    const v = texto.trim();
    setEditando(false);
    if (!v || v === item.texto) { setTexto(item.texto); if (!v) onErro("O item não pode ficar vazio."); return; }
    void run(() => renomear.mutateAsync({ id: item.id, texto: v }));
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); salvar(); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setTexto(item.texto); setEditando(false); }
  };

  return (
    <div className="group flex min-w-0 flex-1 items-center gap-2" data-testid="ops-checklist-item" data-feito={item.feito ? "1" : "0"}>
      <button type="button" onClick={() => void run(() => marcar.mutateAsync({ taskId, id: item.id, feito: !item.feito }))} disabled={!podeMarcar}
        role="checkbox" aria-checked={item.feito} aria-label={`${item.feito ? "Desmarcar" : "Marcar"} ${item.texto}`}
        className={cn("grid size-[18px] shrink-0 place-items-center rounded-[5px] ring-1 transition disabled:cursor-not-allowed",
          item.feito ? "bg-blue-600 text-white ring-blue-600" : "bg-white text-transparent ring-slate-300 hover:ring-slate-400")}>
        <Check className="size-3.5" strokeWidth={3} aria-hidden />
      </button>
      {editando ? (
        <input value={texto} autoFocus maxLength={200} onChange={(e) => setTexto(e.target.value)} onKeyDown={onKey} onBlur={salvar}
          aria-label="Texto do item" data-testid="ops-checklist-rename" className="h-7 min-w-0 flex-1 rounded-md border-0 px-2 text-sm ring-2 ring-blue-500 focus:outline-none" />
      ) : podeEditar ? (
        <button type="button" onClick={() => { setTexto(item.texto); setEditando(true); }} title="Clique para mudar o texto"
          className={cn("min-w-0 flex-1 truncate rounded px-1 text-left text-sm hover:bg-slate-50", item.feito ? "text-slate-400 line-through" : "text-slate-800")}>
          {item.texto}
        </button>
      ) : (
        <span className={cn("min-w-0 flex-1 truncate px-1 text-sm", item.feito ? "text-slate-400 line-through" : "text-slate-800")}>{item.texto}</span>
      )}
      {item.feito && item.feito_por_nome && <span className="hidden shrink-0 text-[11px] text-slate-400 sm:inline">{item.feito_por_nome.split(" ")[0]}</span>}
      {podeEditar && !editando && (
        <button type="button" onClick={() => void run(() => tirar.mutateAsync(item.id))} aria-label={`Tirar ${item.texto} da checklist`}
          className="shrink-0 rounded p-1 text-slate-300 opacity-60 hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100">
          <X className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  );
}

function NovoItem({ taskId, onErro, vazio }: { taskId: string; onErro: (m: string | null) => void; vazio: boolean }) {
  const add = useChecklistAdd();
  const [texto, setTexto] = useState("");
  const [incluindo, setIncluindo] = useState(0);
  const ref = useRef<HTMLInputElement>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const v = texto.trim();
    if (!v) return;
    onErro(null);
    try { await add.mutateAsync({ taskId, texto: v }); setTexto((c) => (c.trim() === v ? "" : c)); ref.current?.focus(); }
    catch (err) { onErro(errorMessage(err)); }
  }
  async function colar(e: ClipboardEvent<HTMLInputElement>) {
    const linhas = e.clipboardData.getData("text").split(/\r?\n/).map((l) => l.replace(/^\s*(\[[ xX]?\]|[-*•]|\d+[.)])\s*/, "").trim()).filter(Boolean);
    if (linhas.length < 2) return;
    e.preventDefault();
    onErro(null);
    const lote = linhas.slice(0, 50).map((l) => l.slice(0, 200));
    let falhas = 0;
    setIncluindo(lote.length);
    for (const l of lote) { try { await add.mutateAsync({ taskId, texto: l }); } catch { falhas += 1; } }
    setIncluindo(0);
    const ok = lote.length - falhas;
    if (ok) toast.success(`${ok} ${ok === 1 ? "item incluído" : "itens incluídos"} na checklist.`);
    if (falhas) onErro(`${falhas} item(ns) não puderam ser incluídos.`);
    ref.current?.focus();
  }
  return (
    <form onSubmit={enviar} className={cn("flex items-center gap-2 px-2 py-1.5", !vazio && "border-t border-slate-100", "bg-slate-50/60")} data-testid="ops-checklist-new">
      <Plus className="ml-1 size-4 shrink-0 text-slate-400" aria-hidden />
      <input ref={ref} aria-label="Novo item da checklist" value={texto} maxLength={200} disabled={incluindo > 0}
        onChange={(e) => setTexto(e.target.value)} onPaste={(e) => void colar(e)}
        onKeyDown={(e) => { if (e.key === "Escape" && texto) { e.preventDefault(); e.stopPropagation(); setTexto(""); } }}
        placeholder={incluindo ? `Incluindo ${incluindo} itens…` : vazio ? "Adicionar um passo à checklist… (Enter inclui; colar várias linhas inclui várias)" : "Adicionar item…"}
        className="h-8 min-w-0 flex-1 border-0 bg-transparent px-1 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-0" />
    </form>
  );
}
