import { Sparkles } from "lucide-react";
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button.tsx";
import { errorMessage } from "@/lib/errors.ts";
import { toast } from "@/lib/toastStore.ts";
import { useWaAiLastRun, useWaAiRunNow, type WaAiManualRun } from "./api.ts";

const hora = (iso: string) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date(iso));

/** Texto do resultado da última análise manual. */
export function runText(r: WaAiManualRun | null | undefined, now = Date.now()): string | null {
  if (!r) return null;
  if (r.status === "rodando") {
    return now - new Date(r.requested_at).getTime() < 5 * 60_000 ? "Analisando as conversas das últimas 24 horas..." : `A análise de ${hora(r.requested_at)} não respondeu. Tente de novo.`;
  }
  if (r.status === "falhou") return `Última análise (${hora(r.requested_at)}) falhou: ${r.erro ?? "erro"}`;
  const n = r.sugestoes ?? 0;
  return `Última análise ${hora(r.requested_at)}: ${r.analisadas ?? 0} conversa(s) lida(s) · ${n} possível(is) venda(s)${n ? "" : " nova(s)"}.`;
}

/**
 * 02/12/2026 (pedido do Ander): "Analisar conversas agora" para UM cliente, além da rodada das 3h.
 * Quem pode e o intervalo (10 min por cliente) são conferidos no banco.
 */
export function WaAiRunNow({ clientId }: { clientId: string }) {
  const queryClient = useQueryClient();
  const last = useWaAiLastRun(clientId);
  const run = useWaAiRunNow();
  const prev = useRef<string | null>(null);
  const r = last.data;
  const rodando = r?.status === "rodando" && Date.now() - new Date(r.requested_at).getTime() < 5 * 60_000;

  // Terminou: atualiza a lista de sugestões e avisa.
  useEffect(() => {
    const key = r ? `${r.id}:${r.status}` : null;
    if (prev.current && key && prev.current !== key && r && r.status !== "rodando" && prev.current.startsWith(`${r.id}:rodando`)) {
      void queryClient.invalidateQueries({ queryKey: ["tracking"] });
      if (r.status === "concluida") toast.success(`Análise pronta: ${r.sugestoes ?? 0} possível(is) venda(s).`);
      else toast.error(r.erro ?? "A análise falhou.");
    }
    prev.current = key;
  }, [r, queryClient]);

  return (
    <div className="mb-3 flex flex-col gap-2 rounded-lg bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between" data-testid="wa-ai-agora">
      <p className="text-xs text-slate-600" role="status">{runText(r) ?? "A IA analisa sozinha toda madrugada (3h). Para ver agora, peça a análise."}</p>
      <Button className="w-full shrink-0 sm:w-auto" loading={run.isPending || rodando} disabled={run.isPending || rodando}
        onClick={() => run.mutate(clientId, { onError: (e) => toast.error(errorMessage(e)) })} data-testid="wa-ai-agora-botao">
        <Sparkles className="size-4" aria-hidden /> Analisar conversas agora
      </Button>
    </div>
  );
}
