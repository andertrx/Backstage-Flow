import { type ContatoCor, type ContatoResumo, contagemPorCor, ordenarContatos, resumoContato, textoContato } from "@backstage/shared";
import { ArrowRight, MessagesSquare } from "lucide-react";
import { Link } from "react-router";
import { Card } from "@/components/ui/card.tsx";
import { cn } from "@/lib/cn.ts";
import { useUltimoContato } from "./api.ts";
import { BarraSaude, COR, ContatoBolinha, ContatoIcone, ORDEM_CORES } from "./contatoVisual.tsx";

/**
 * Etapa 56/57 — resumo do "Último contato com o cliente" no Dashboard: a divisão por cor e os clientes há mais tempo sem contato.
 * Verde até 2 dias, amarelo 3–4, vermelho 5+, cinza sem mensagem. A cor sempre vem com ícone e texto. A tela completa é a aba Relacionamento.
 */
export { COR, ContatoBolinha };

const LIMITE = 5;

export function UltimoContatoCard({ clientId = null }: { clientId?: string | null }) {
  const q = useUltimoContato();
  const linhas = ordenarContatos((q.data ?? []).filter((l) => !clientId || l.cliente_id === clientId));
  if (q.isPending || q.isError || linhas.length === 0) return null; // quem não pode ver (ou sem grupo ligado) não vê o quadro
  const conta = contagemPorCor(linhas);
  const mostrar = linhas.slice(0, LIMITE);
  return (
    <Card className="space-y-3 p-4" data-testid="ultimo-contato">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <MessagesSquare className="size-4 text-blue-600" aria-hidden /> Último contato com o cliente
        </h2>
        <Link to="/relacionamento" className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline" data-testid="ultimo-contato-ver-tudo">
          Ver tudo em Relacionamento <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      {linhas.length > 1 && <BarraSaude contagem={conta} total={linhas.length} />}
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600" data-testid="ultimo-contato-resumo">
        {ORDEM_CORES.map((c: ContatoCor) => (
          <span key={c} className="inline-flex items-center gap-1.5"><ContatoBolinha cor={c} /><b className="tabular-nums">{conta[c]}</b> {COR[c].label}</span>
        ))}
      </p>
      <ul className="divide-y divide-slate-100">
        {mostrar.map((l) => (
          <li key={l.cliente_id} className="flex items-center gap-3 py-2 text-sm" data-testid="ultimo-contato-linha" data-cor={l.resumo.cor}>
            <ContatoIcone cor={l.resumo.cor} />
            <Link to={`/clientes/${l.cliente_id}`} className="min-w-0 flex-1 truncate font-medium text-slate-900 hover:text-blue-700">{l.cliente_nome}</Link>
            <span className={cn("shrink-0 text-xs", COR[l.resumo.cor].text)}>{textoContato(l.resumo, l.desde)}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-500">
        {linhas.length > LIMITE ? `Os ${LIMITE} há mais tempo sem contato, de ${linhas.length} clientes. ` : ""}
        Pelas mensagens nos grupos de WhatsApp dos clientes (sem ler o texto). Os avisos que o próprio CRM manda no grupo contam e aparecem como “aviso do CRM”.
      </p>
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
