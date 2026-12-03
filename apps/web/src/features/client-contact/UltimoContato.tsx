import { type ContatoCor, type ContatoResumo, ordenarContatos, resumoContato, textoContato } from "@backstage/shared";
import { MessagesSquare } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Card } from "@/components/ui/card.tsx";
import { cn } from "@/lib/cn.ts";
import { useUltimoContato } from "./api.ts";

/**
 * Etapa 56 — Último contato com o cliente, pelos grupos de WhatsApp ligados a clientes.
 * Verde até 2 dias, amarelo 3–4, vermelho 5+, cinza sem mensagem desde que começamos a contar. Relatórios automáticos não contam.
 * A cor nunca vem sozinha: sempre com o rótulo e o texto ("há 3 dias · cliente").
 */
export const COR: Record<ContatoCor, { dot: string; label: string; text: string }> = {
  vermelho: { dot: "bg-red-500", label: "5 dias ou mais", text: "text-red-700" },
  amarelo: { dot: "bg-amber-400", label: "3 a 4 dias", text: "text-amber-800" },
  verde: { dot: "bg-emerald-500", label: "até 2 dias", text: "text-emerald-700" },
  sem_dado: { dot: "bg-slate-300", label: "sem mensagem", text: "text-slate-500" },
};

export function ContatoBolinha({ cor }: { cor: ContatoCor }) {
  return <span className={cn("inline-block size-2.5 shrink-0 rounded-full", COR[cor].dot)} aria-label={COR[cor].label} title={COR[cor].label} />;
}

const LIMITE = 8;

export function UltimoContatoCard({ clientId = null }: { clientId?: string | null }) {
  const q = useUltimoContato();
  const [todos, setTodos] = useState(false);
  const linhas = ordenarContatos((q.data ?? []).filter((l) => !clientId || l.cliente_id === clientId));
  if (q.isPending || q.isError || linhas.length === 0) return null; // quem não pode ver (ou sem grupo ligado) não vê o quadro
  const conta = (c: ContatoCor) => linhas.filter((l) => l.resumo.cor === c).length;
  const mostrar = todos ? linhas : linhas.slice(0, LIMITE);
  return (
    <Card className="space-y-3 p-4" data-testid="ultimo-contato">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <MessagesSquare className="size-4 text-blue-600" aria-hidden /> Último contato com o cliente
        </h2>
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600" data-testid="ultimo-contato-resumo">
          {(["vermelho", "amarelo", "verde", "sem_dado"] as ContatoCor[]).map((c) => (
            <span key={c} className="inline-flex items-center gap-1.5"><ContatoBolinha cor={c} /><b className="tabular-nums">{conta(c)}</b> {COR[c].label}</span>
          ))}
        </p>
      </div>
      <ul className="divide-y divide-slate-100">
        {mostrar.map((l) => (
          <li key={l.cliente_id} className="flex items-center gap-3 py-2 text-sm" data-testid="ultimo-contato-linha" data-cor={l.resumo.cor}>
            <ContatoBolinha cor={l.resumo.cor} />
            <Link to={`/clientes/${l.cliente_id}`} className="min-w-0 flex-1 truncate font-medium text-slate-900 hover:text-blue-700">{l.cliente_nome}</Link>
            <span className={cn("shrink-0 text-xs", COR[l.resumo.cor].text)}>{textoContato(l.resumo, l.desde)}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Pelas mensagens nos grupos de WhatsApp dos clientes (sem ler o texto). Relatórios automáticos não contam.
        </p>
        {linhas.length > LIMITE && (
          <button type="button" className="text-xs font-medium text-blue-700 hover:underline" onClick={() => setTodos((v) => !v)} data-testid="ultimo-contato-todos">
            {todos ? "Mostrar menos" : `Ver todos (${linhas.length})`}
          </button>
        )}
      </div>
    </Card>
  );
}

/** Uma linha para a ficha do cliente. */
export function UltimoContatoLinha({ clientId }: { clientId: string }) {
  const q = useUltimoContato();
  const l = (q.data ?? []).find((x) => x.cliente_id === clientId);
  if (!l) return null;
  const r: ContatoResumo = resumoContato(l);
  return (
    <p className="flex items-center gap-2 text-sm text-slate-700" data-testid="ultimo-contato-ficha" data-cor={r.cor}>
      <ContatoBolinha cor={r.cor} />
      <span>Último contato no grupo{l.grupo_nome ? ` “${l.grupo_nome}”` : ""}: <span className={COR[r.cor].text}>{textoContato(r, l.desde)}</span></span>
    </p>
  );
}
