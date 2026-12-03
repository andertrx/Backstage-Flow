import { type ContatoCor, type ContatoFiltro } from "@backstage/shared";
import { AlertTriangle, CheckCircle2, CircleDashed, Clock, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn.ts";

/**
 * Etapa 57 — peças visuais do "Último contato": a cor SEMPRE vem com um ícone de forma diferente e um rótulo
 * (verde = círculo com ✓, amarelo = relógio, vermelho = triângulo de alerta, cinza = círculo tracejado), nunca só a cor.
 * Os tons seguem as classes do tema (claro e escuro), como o resto do sistema.
 */
export const COR: Record<ContatoCor, { dot: string; label: string; curto: string; text: string; faixa: string; icon: LucideIcon; ring: string }> = {
  vermelho: { dot: "bg-red-500", label: "5 dias ou mais", curto: "Sem contato", text: "text-red-700", faixa: "bg-red-50", icon: AlertTriangle, ring: "ring-red-200" },
  amarelo: { dot: "bg-amber-400", label: "3 a 4 dias", curto: "Atenção", text: "text-amber-800", faixa: "bg-amber-50", icon: Clock, ring: "ring-amber-200" },
  verde: { dot: "bg-emerald-500", label: "até 2 dias", curto: "Em dia", text: "text-emerald-700", faixa: "bg-emerald-50", icon: CheckCircle2, ring: "ring-emerald-200" },
  sem_dado: { dot: "bg-slate-300", label: "sem mensagem", curto: "Sem informação", text: "text-slate-500", faixa: "bg-slate-50", icon: CircleDashed, ring: "ring-slate-200" },
};

export const ORDEM_CORES: ContatoCor[] = ["vermelho", "amarelo", "verde", "sem_dado"];

export function ContatoBolinha({ cor }: { cor: ContatoCor }) {
  return <span className={cn("inline-block size-2.5 shrink-0 rounded-full", COR[cor].dot)} aria-label={COR[cor].label} title={COR[cor].label} />;
}

export function ContatoIcone({ cor, className }: { cor: ContatoCor; className?: string }) {
  const Icon = COR[cor].icon;
  return <Icon className={cn("size-4 shrink-0", COR[cor].text, className)} aria-hidden />;
}

/**
 * Barra única com a divisão da carteira por cor (segmentos com 2 px de respiro e pontas arredondadas).
 * Cada segmento é clicável quando `onPick` é passado (vira filtro).
 */
export function BarraSaude({ contagem, total, onPick, ativo }: { contagem: Record<ContatoCor, number>; total: number; onPick?: (c: ContatoFiltro) => void; ativo?: ContatoFiltro }) {
  const partes = ORDEM_CORES.filter((c) => contagem[c] > 0);
  if (total === 0 || partes.length === 0) return null;
  return (
    <div className="flex h-3 w-full gap-0.5" role="group" aria-label="Divisão dos clientes por tempo sem contato" data-testid="barra-saude">
      {partes.map((c) => {
        const seg = (
          <span className={cn("block h-full w-full rounded-sm", COR[c].dot, ativo && ativo !== "todos" && ativo !== c && "opacity-30")} />
        );
        return onPick ? (
          <button key={c} type="button" style={{ flexGrow: contagem[c] }} className="h-full min-w-2 basis-0 rounded-sm outline-offset-2 transition-opacity focus-visible:outline-2 focus-visible:outline-blue-500"
            onClick={() => onPick(ativo === c ? "todos" : c)} aria-label={`${contagem[c]} ${COR[c].label}`} title={`${contagem[c]} · ${COR[c].label}`}>{seg}</button>
        ) : (
          <span key={c} style={{ flexGrow: contagem[c] }} className="h-full min-w-2 basis-0" title={`${contagem[c]} · ${COR[c].label}`}>{seg}</span>
        );
      })}
    </div>
  );
}
