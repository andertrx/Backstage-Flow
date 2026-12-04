import { describe, expect, it } from "vitest";
import { contagemPorCor, corDoContato, dataHoraBr, diasDesde, faixaNaRegua, filtrarContatos, ordenarContatos, posicaoNaRegua, REGUA_FAIXAS, REGUA_MARCAS, agoraBrasiliaLocal, brasiliaParaIso, quemContato, resumoContato, textoContato } from "./ultimoContato.ts";

// 03/12/2026 13:00 em Brasília
const NOW = Date.parse("2026-12-03T16:00:00Z");
const linha = (id: string, o: Partial<{ v: string; t: string; c: string; m: string; k: string; x: string; xt: string }> = {}) => ({
  cliente_id: id, cliente_nome: id, grupo_nome: null, ultima_voce_em: o.v ?? null, ultima_time_em: o.t ?? null, ultima_cliente_em: o.c ?? null, ultima_manual_em: o.m ?? null, ultima_crm_em: o.k ?? null, ultima_externo_em: o.x ?? null, ultima_externo_tipo: o.xt ?? null, desde: "2026-12-03T16:07:00Z",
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

  it("régua de dias: cada dia é uma célula, as faixas seguem as cores e além de 14 dias fica na ponta", () => {
    expect(posicaoNaRegua(null)).toBeNull();
    expect(posicaoNaRegua(0)).toEqual({ pct: (0.5 / 15) * 100, alemDaPonta: false });
    expect(posicaoNaRegua(14)?.alemDaPonta).toBe(false);
    expect(posicaoNaRegua(30)).toEqual({ pct: (14.5 / 15) * 100, alemDaPonta: true });
    // o marcador de cada cor cai dentro da faixa da mesma cor
    for (const f of REGUA_FAIXAS) {
      const { left, width } = faixaNaRegua(f);
      for (const d of [f.de, f.ate]) {
        const p = posicaoNaRegua(d)!.pct;
        expect(p).toBeGreaterThan(left);
        expect(p).toBeLessThan(left + width);
        expect(corDoContato(d)).toBe(f.cor);
      }
    }
    const larguras = REGUA_FAIXAS.map((f) => faixaNaRegua(f).width).reduce((a, b) => a + b, 0);
    expect(Math.round(larguras)).toBe(100);
    expect(REGUA_MARCAS.map((m) => m.rotulo)).toEqual(["hoje", "2", "4", "6", "8", "10", "12", "14+"]);
  });

  it("contagem por cor e filtro por cor e nome (sem acento)", () => {
    const l = ordenarContatos([linha("Verde", { v: "2026-12-03T12:00:00Z" }), linha("Amarelo", { c: "2026-11-30T12:00:00Z" }), linha("Ação Vermelha", { c: "2026-11-20T12:00:00Z" }), linha("Vazio")], NOW);
    expect(contagemPorCor(l)).toEqual({ vermelho: 1, amarelo: 1, verde: 1, sem_dado: 1 });
    expect(filtrarContatos(l, "vermelho", "").map((x) => x.cliente_id)).toEqual(["Ação Vermelha"]);
    expect(filtrarContatos(l, "todos", "acao").map((x) => x.cliente_id)).toEqual(["Ação Vermelha"]);
    expect(filtrarContatos(l, "verde", "amarelo")).toEqual([]);
    expect(filtrarContatos(l, "todos", "").length).toBe(4);
  });

  it("data e hora no horário de Brasília", () => {
    expect(dataHoraBr("2026-12-02T14:50:05Z")).toBe("02/12 às 11:50");
  });

  it("mostra o nome de quem da agência mandou (principal e time) e cai no rótulo antigo sem nome", () => {
    const base = { ultima_voce_em: null, ultima_time_em: null, ultima_cliente_em: null, ultima_manual_em: null };
    const ontem = "2026-12-02T15:00:00Z";
    const voce = resumoContato({ ...base, ultima_voce_em: ontem, ultima_voce_nome: "Ander" }, NOW);
    expect(quemContato(voce)).toBe("Ander");
    expect(textoContato(voce, null)).toBe("ontem · Ander");
    const time = resumoContato({ ...base, ultima_time_em: ontem, ultima_time_nome: "Ana" }, NOW);
    expect(quemContato(time)).toBe("Ana (time)");
    expect(quemContato(resumoContato({ ...base, ultima_time_em: ontem }, NOW))).toBe("time da agência");
    expect(quemContato(resumoContato({ ...base, ultima_voce_em: ontem }, NOW))).toBe("você");
    expect(quemContato(resumoContato({ ...base, ultima_cliente_em: ontem, ultima_time_nome: "Ana" }, NOW))).toBe("cliente");
  });

  it("o aviso do CRM conta como contato, mas aparece identificado (Etapa 60)", () => {
    const r = resumoContato(linha("a", { k: "2026-12-02T12:00:00Z", c: "2026-11-25T12:00:00Z" }), NOW);
    expect(r).toMatchObject({ lado: "crm", dias: 1, cor: "verde" });
    expect(quemContato(r)).toBe("aviso do CRM");
    expect(textoContato(r, null)).toBe("ontem · aviso do CRM");
    // mensagem real mais nova passa por cima; em empate vale a real; o aviso vale mais que a data informada à mão
    expect(resumoContato(linha("b", { k: "2026-12-01T12:00:00Z", c: "2026-12-02T12:00:00Z" }), NOW).lado).toBe("cliente");
    expect(resumoContato(linha("c", { k: "2026-12-02T12:00:00Z", c: "2026-12-02T12:00:00Z" }), NOW).lado).toBe("cliente");
    expect(resumoContato(linha("d", { k: "2026-12-02T12:00:00Z", m: "2026-12-02T12:00:00Z" }), NOW).lado).toBe("crm");
  });

  it("contato por fora registrado à mão conta e aparece com o tipo (Etapa 61)", () => {
    const r = resumoContato(linha("a", { x: "2026-12-02T12:00:00Z", xt: "ligacao", c: "2026-11-25T12:00:00Z" }), NOW);
    expect(r).toMatchObject({ lado: "externo", dias: 1, cor: "verde", quem: "ligação" });
    expect(textoContato(r, null)).toBe("ontem · ligação");
    expect(quemContato(resumoContato(linha("b", { x: "2026-12-02T12:00:00Z", xt: "reuniao" }), NOW))).toBe("reunião");
    expect(quemContato(resumoContato(linha("c", { x: "2026-12-02T12:00:00Z" }), NOW))).toBe("contato por fora");
    // mensagem real mais nova ou igual passa por cima; o contato por fora vale mais que aviso do CRM e data informada
    expect(resumoContato(linha("d", { x: "2026-12-01T12:00:00Z", xt: "ligacao", c: "2026-12-02T12:00:00Z" }), NOW).lado).toBe("cliente");
    expect(resumoContato(linha("e", { x: "2026-12-02T12:00:00Z", xt: "ligacao", k: "2026-12-02T12:00:00Z", m: "2026-12-02T12:00:00Z" }), NOW).lado).toBe("externo");
  });

  it("data e hora do campo vêm de Brasília", () => {
    expect(brasiliaParaIso("2026-12-03T10:30")).toBe("2026-12-03T13:30:00.000Z");
    expect(brasiliaParaIso("03/12/2026")).toBeNull();
    expect(agoraBrasiliaLocal(Date.parse("2026-12-03T13:30:00Z"))).toBe("2026-12-03T10:30");
  });
});
