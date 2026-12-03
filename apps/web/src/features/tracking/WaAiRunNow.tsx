import { Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/field.tsx";
import { errorMessage } from "@/lib/errors.ts";
import { toast } from "@/lib/toastStore.ts";
import { useWaAiCount, useWaAiLastRun, useWaAiRunNow, type WaAiManualRun } from "./api.ts";

const TZ = "America/Sao_Paulo";
const hora = (iso: string) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(iso));
const diaBr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** Tempo máximo esperando uma análise (ela trabalha em rodadas de ~90 s). */
export const RUN_TIMEOUT_MS = 30 * 60_000;
/** O botão manual olha no máximo 31 dias para trás (decisão do Ander, 03/12/2026). */
export const MAX_DIAS = 31;

/** Data de hoje (aaaa-mm-dd) no fuso de Brasília, menos `menos` dias. */
export function diaSP(menos = 0, now = Date.now()): string {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - menos);
  return d.toISOString().slice(0, 10);
}

/** Período válido? Devolve o motivo quando não é (as mesmas regras do banco). */
export function periodoInvalido(de: string, ate: string, now = Date.now()): string | null {
  if (!de || !ate) return "Escolha as duas datas.";
  if (ate > diaSP(0, now)) return 'A data "Até" não pode ser depois de hoje.';
  if (de > ate) return 'A data "De" precisa ser antes da data "Até".';
  if (de < diaSP(MAX_DIAS, now)) return `Dá para analisar no máximo ${MAX_DIAS} dias para trás.`;
  return null;
}

/** Texto do resultado da última análise manual. */
export function runText(r: WaAiManualRun | null | undefined, now = Date.now()): string | null {
  if (!r) return null;
  const periodo = r.periodo_de && r.periodo_ate ? ` (${diaBr(r.periodo_de)} a ${diaBr(r.periodo_ate)})` : "";
  if (r.status === "rodando") {
    if (now - new Date(r.requested_at).getTime() >= RUN_TIMEOUT_MS) return `A análise de ${hora(r.requested_at)} não respondeu. Tente de novo.`;
    return r.pendentes ? `Analisando${periodo}: ${r.analisadas ?? 0} de ${r.pendentes} conversa(s)...` : "Analisando as conversas...";
  }
  if (r.status === "falhou") return `Última análise (${hora(r.requested_at)}) falhou: ${r.erro ?? "erro"}`;
  const n = r.sugestoes ?? 0;
  const lidas = r.analisadas ?? 0;
  const sobrou = r.pendentes && r.pendentes > lidas ? ` Ficaram ${r.pendentes - lidas} sem ler: peça de novo para continuar.` : "";
  return `Última análise ${hora(r.requested_at)}${periodo}: ${lidas} conversa(s) lida(s) · ${n} possível(is) venda(s)${n ? "" : " nova(s)"}.${sobrou}`;
}

/**
 * "Analisar conversas agora" para UM cliente, além da rodada das 3h (que olha os últimos 3 dias).
 * 03/12/2026: período "De / Até" (até 31 dias para trás) e, por padrão, só as conversas que a IA ainda não leu
 * (marca de leitura). A tela mostra quantas serão lidas antes de gastar. Quem pode e os limites são conferidos no banco.
 */
export function WaAiRunNow({ clientId }: { clientId: string }) {
  const queryClient = useQueryClient();
  const last = useWaAiLastRun(clientId);
  const run = useWaAiRunNow();
  const prev = useRef<string | null>(null);
  const [de, setDe] = useState(() => diaSP(2));
  const [ate, setAte] = useState(() => diaSP(0));
  const [reavaliar, setReavaliar] = useState(false);
  const invalido = periodoInvalido(de, ate);
  const input = invalido ? null : { clientId, from: de, to: ate, reavaliar };
  const count = useWaAiCount(input);
  const r = last.data;
  const rodando = r?.status === "rodando" && Date.now() - new Date(r.requested_at).getTime() < RUN_TIMEOUT_MS;
  const n = count.data ?? 0;

  // Terminou: atualiza a lista de sugestões e a contagem, e avisa.
  useEffect(() => {
    const key = r ? `${r.id}:${r.status}` : null;
    if (prev.current && key && prev.current !== key && r && r.status !== "rodando" && prev.current.startsWith(`${r.id}:rodando`)) {
      void queryClient.invalidateQueries({ queryKey: ["tracking"] });
      if (r.status === "concluida") toast.success(`Análise pronta: ${r.sugestoes ?? 0} possível(is) venda(s).`);
      else toast.error(r.erro ?? "A análise falhou.");
    }
    prev.current = key;
  }, [r, queryClient]);

  const aviso = invalido
    ?? (count.isError ? errorMessage(count.error) : null)
    ?? (count.isLoading ? "Contando as conversas..." : n === 0
      ? (reavaliar ? "Nenhuma conversa guardada nesse período." : "Nada novo nesse período: a IA já leu todas as conversas.")
      : `${n} conversa(s) ${reavaliar ? "no período" : "ainda não lida(s) pela IA"}.`);

  return (
    <div className="mb-3 space-y-3 rounded-lg bg-slate-50 p-3" data-testid="wa-ai-agora">
      <p className="text-xs text-slate-600" role="status">
        {runText(r) ?? "A IA analisa sozinha toda madrugada (3h) as conversas dos últimos 3 dias que ainda não leu. Para ver agora, escolha o período."}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
        <label className="text-xs text-slate-600">De
          <Input type="date" className="mt-1" value={de} min={diaSP(MAX_DIAS)} max={ate || diaSP(0)} onChange={(e) => setDe(e.target.value)} data-testid="wa-ai-de" />
        </label>
        <label className="text-xs text-slate-600">Até
          <Input type="date" className="mt-1" value={ate} min={de || diaSP(MAX_DIAS)} max={diaSP(0)} onChange={(e) => setAte(e.target.value)} data-testid="wa-ai-ate" />
        </label>
        <label className="col-span-2 flex items-center gap-2 text-xs text-slate-700 sm:pb-2">
          <input type="checkbox" className="size-4 accent-blue-600" checked={reavaliar} onChange={(e) => setReavaliar(e.target.checked)} data-testid="wa-ai-reavaliar" />
          Reavaliar também as já lidas
        </label>
      </div>
      <p className={`text-xs ${invalido || count.isError ? "text-red-700" : "text-slate-700"}`} data-testid="wa-ai-contagem">{aviso}</p>
      <Button className="w-full sm:w-auto" loading={run.isPending || rodando} disabled={run.isPending || rodando || !input || !n}
        onClick={() => input && run.mutate(input, { onError: (e) => toast.error(errorMessage(e)) })} data-testid="wa-ai-agora-botao">
        <Sparkles className="size-4" aria-hidden /> {n ? `Analisar ${n} conversa(s) agora` : "Analisar conversas agora"}
      </Button>
    </div>
  );
}
