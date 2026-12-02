import { describe, expect, it } from "vitest";
import { diaSP, periodoInvalido, runText } from "./WaAiRunNow.tsx";

describe("análise da IA na hora (02/12/2026; período e marca de leitura em 03/12/2026)", () => {
  const base = { id: "r", client_id: "c", requested_at: "2026-12-02T15:00:00Z", analisadas: null, sugestoes: null, erro: null, finished_at: null };
  const t0 = new Date("2026-12-02T15:01:00Z").getTime();

  it("descreve rodando (com progresso), pronta, sobra, falha e sem resposta", () => {
    expect(runText(null)).toBeNull();
    expect(runText({ ...base, status: "rodando" }, t0)).toContain("Analisando");
    expect(runText({ ...base, status: "rodando", analisadas: 20, pendentes: 58, periodo_de: "2026-11-30", periodo_ate: "2026-12-02" }, t0))
      .toBe("Analisando (30/11 a 02/12): 20 de 58 conversa(s)...");
    expect(runText({ ...base, status: "rodando" }, t0 + 31 * 60_000)).toContain("não respondeu");
    expect(runText({ ...base, status: "concluida", analisadas: 12, sugestoes: 2 }, t0)).toBe("Última análise 02/12, 12:00: 12 conversa(s) lida(s) · 2 possível(is) venda(s).");
    expect(runText({ ...base, status: "concluida", analisadas: 500, sugestoes: 0, pendentes: 520 }, t0)).toContain("Ficaram 20 sem ler");
    expect(runText({ ...base, status: "falhou", erro: "A chave da Anthropic foi recusada." }, t0)).toContain("falhou: A chave");
  });

  it("período: até 31 dias para trás, nada no futuro, De antes de Até (fuso de Brasília)", () => {
    // 02/12/2026 01:00 UTC ainda é 01/12 em Brasília
    expect(diaSP(0, new Date("2026-12-02T01:00:00Z").getTime())).toBe("2026-12-01");
    expect(diaSP(31, t0)).toBe("2026-11-01");
    expect(periodoInvalido("2026-11-30", "2026-12-02", t0)).toBeNull();
    expect(periodoInvalido("2026-11-01", "2026-12-02", t0)).toBeNull();
    expect(periodoInvalido("2026-10-31", "2026-12-02", t0)).toContain("31 dias");
    expect(periodoInvalido("2026-12-01", "2026-12-03", t0)).toContain("depois de hoje");
    expect(periodoInvalido("2026-12-02", "2026-12-01", t0)).toContain("antes");
    expect(periodoInvalido("", "2026-12-01", t0)).toContain("duas datas");
  });
});
