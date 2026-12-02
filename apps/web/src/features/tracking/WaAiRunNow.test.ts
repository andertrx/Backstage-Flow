import { describe, expect, it } from "vitest";
import { runText } from "./WaAiRunNow.tsx";

describe("análise da IA na hora (02/12/2026)", () => {
  const base = { id: "r", client_id: "c", requested_at: "2026-12-02T15:00:00Z", analisadas: null, sugestoes: null, erro: null, finished_at: null };
  it("descreve rodando, pronta, falha e sem resposta", () => {
    const t0 = new Date("2026-12-02T15:01:00Z").getTime();
    expect(runText(null)).toBeNull();
    expect(runText({ ...base, status: "rodando" }, t0)).toContain("Analisando");
    expect(runText({ ...base, status: "rodando" }, t0 + 10 * 60_000)).toContain("não respondeu");
    expect(runText({ ...base, status: "concluida", analisadas: 12, sugestoes: 2 }, t0)).toBe("Última análise 02/12, 12:00: 12 conversa(s) lida(s) · 2 possível(is) venda(s).");
    expect(runText({ ...base, status: "falhou", erro: "A chave da Anthropic foi recusada." }, t0)).toContain("falhou: A chave");
  });
});
