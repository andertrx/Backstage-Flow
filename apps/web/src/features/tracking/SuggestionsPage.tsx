import { useState } from "react";
import { useActiveClients } from "@/features/clients/api.ts";
import { Select } from "@/components/ui/field.tsx";
import { SuggestionsSection } from "./SuggestionsSection.tsx";
import { WaAiRunNow } from "./WaAiRunNow.tsx";
import { useWaAiRunClients, useWaSuggestions } from "./api.ts";

/**
 * Vendas sugeridas pela IA para quem não tem o Tracking (papel Equipe): o Account Manager do cliente vê e decide.
 * O banco só devolve as sugestões dos clientes de que a pessoa é Account Manager (ou gestor/administrador).
 * 02/12/2026: "Analisar conversas agora" também aqui, só para os clientes em que o banco deixa pedir.
 */
export function SuggestionsPage() {
  const suggestions = useWaSuggestions(true);
  const { data: clients = [] } = useActiveClients();
  const { data: runClients = [] } = useWaAiRunClients();
  const [picked, setPicked] = useState("");
  const clientId = runClients.length === 1 ? runClients[0]!.client_id : picked;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Vendas sugeridas</h1>
        <p className="text-sm text-slate-600">A IA lê as conversas do dia e sugere onde pode ter havido venda. Confira no WhatsApp e decida. Aparecem só os seus clientes.</p>
      </div>
      {runClients.length > 0 && (
        <div className="space-y-2" data-testid="wa-ai-agora-clientes">
          {runClients.length > 1 && (
            <Select aria-label="Cliente para analisar agora" className="w-full sm:w-72" value={picked} onChange={(e) => setPicked(e.target.value)}>
              <option value="">Escolha o cliente para analisar agora</option>
              {runClients.map((c) => <option key={c.client_id} value={c.client_id}>{c.client_name}</option>)}
            </Select>
          )}
          {clientId && <WaAiRunNow key={clientId} clientId={clientId} />}
        </div>
      )}
      <SuggestionsSection suggestions={suggestions.data ?? []} clientName={(id) => clients.find((c) => c.id === id)?.name ?? "Cliente"} />
    </div>
  );
}
