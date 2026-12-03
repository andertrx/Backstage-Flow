import { describe, expect, it } from "vitest";
import { corDoContato, diasDesde, ordenarContatos, resumoContato, textoContato } from "./ultimoContato.ts";

// 03/12/2026 13:00 em Brasília
const NOW = Date.parse("2026-12-03T16:00:00Z");
const linha = (id: string, o: Partial<{ v: string; t: string; c: string; m: string }> = {}) => ({
  cliente_id: id, cliente_nome: id, grupo_nome: null, ultima_voce_em: o.v ?? null, ultima_time_em: o.t ?? null, ultima_cliente_em: o.c ?? null, ultima_manual_em: o.m ?? null, desde: "2026-12-03T16:07:00Z",
});

describe("último contato (Etapa 56)", () => {
  it("dias pelo calendário de Brasília", () => {
    expect(diasDesde("2026-12-03T12:00:00Z", NOW)).toBe(0);
    expect(diasDesde("2026-12-03T02:00:00Z", NOW)).toBe(1); // 02/12 23h em Brasília = ontem
    expect(diasDesde("2026-11-28T15:00:00Z", NOW)).toBe(5);
  });

  it("escala do Ander: até 2 verde, 3–4 amarelo, 5+ vermelho, sem mensagem cinza", () => {
    expect([0, 1, 2, 3, 4, 5, 30].map(corDoContato)).toEqual(["verde", "verde", "verde", "amarelo", "amarelo", "vermelho", "vermelho"]);
    expect(corDoContato(null)).toBe("sem_dado");
  });

  it("a mensagem mais recente de qualquer lado decide; o time da agência conta como contato", () => {
    const r = resumoContato(linha("a", { v: "2026-11-25T12:00:00Z", t: "2026-12-01T12:00:00Z", c: "2026-11-29T12:00:00Z" }), NOW);
    expect(r).toEqual({ ultima: "2026-12-01T12:00:00Z", lado: "time", dias: 2, cor: "verde" });
    expect(textoContato(r, null)).toBe("há 2 dias · time da agência");
    expect(resumoContato(linha("b"), NOW).cor).toBe("sem_dado");
    expect(textoContato(resumoContato(linha("b"), NOW), "2026-12-03T16:07:00Z")).toBe("sem mensagem desde 03/12");
    expect(textoContato(resumoContato(linha("c", { c: "2026-12-03T15:00:00Z" }), NOW), null)).toBe("hoje · cliente");
  });

  it("ordem: vermelhos (mais antigos primeiro), amarelos, sem dado, verdes", () => {
    const out = ordenarContatos([
      linha("verde", { v: "2026-12-03T12:00:00Z" }), linha("vazio"), linha("amarelo", { c: "2026-11-30T12:00:00Z" }),
      linha("vermelho5", { v: "2026-11-28T12:00:00Z" }), linha("vermelho9", { c: "2026-11-24T12:00:00Z" }),
    ], NOW).map((x) => x.cliente_id);
    expect(out).toEqual(["vermelho9", "vermelho5", "amarelo", "vazio", "verde"]);
  });

  it("data informada à mão serve de ponto de partida; mensagem real mais nova passa por cima; em empate vale a real", () => {
    const m = resumoContato(linha("a", { m: "2026-11-29T12:00:00Z" }), NOW);
    expect(m).toEqual({ ultima: "2026-11-29T12:00:00Z", lado: "manual", dias: 4, cor: "amarelo" });
    expect(textoContato(m, null)).toBe("há 4 dias · informado à mão");
    expect(resumoContato(linha("b", { m: "2026-11-29T12:00:00Z", c: "2026-12-02T12:00:00Z" }), NOW).lado).toBe("cliente");
    expect(resumoContato(linha("c", { m: "2026-12-02T12:00:00Z", c: "2026-12-02T12:00:00Z" }), NOW).lado).toBe("cliente");
    expect(resumoContato(linha("d", { m: "2026-12-02T12:00:00Z", c: "2026-11-20T12:00:00Z" }), NOW).lado).toBe("manual");
  });
});
