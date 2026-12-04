import { describe, expect, it } from "vitest";
import { horarioVigente, normalizarHorarios, ordenarUrgentes, precisaAvisar, textoUrgencia, urgenciaDoSaldo } from "./aviso.ts";

const NOW = new Date("2026-12-04T15:00:00Z"); // 12:00 em Brasília
const base = {
  status: "ativa", available_micros: 100_000_000, spend_last_7_days_micros: 100_000_000, spend_days: 2, low_balance_days: 3,
  low_balance_amount_micros: null, issues: [], captured_at: "2026-12-04T14:00:00Z",
  available_basis: "meta_prepaid_balance", is_prepay: true, funding_description: null,
};

describe("urgência do saldo (Etapa 59)", () => {
  it("sem saldo e saldo que dura até o limite entram; em dia não", () => {
    expect(urgenciaDoSaldo({ ...base, available_micros: 0 }, 2, NOW)?.tipo).toBe("sem_saldo");
    // gasto médio 50 mi/dia; 100 mi duram 2 dias
    expect(urgenciaDoSaldo(base, 2, NOW)).toMatchObject({ tipo: "acaba", dias: 2 });
    expect(urgenciaDoSaldo({ ...base, available_micros: 150_000_000 }, 2, NOW)).toBeNull();
    expect(urgenciaDoSaldo({ ...base, available_micros: 150_000_000 }, 3, NOW)?.tipo).toBe("acaba");
  });

  it("não inventa: sem saldo informado, sem gasto, cartão ou conta desativada não entram", () => {
    expect(urgenciaDoSaldo({ ...base, available_micros: null }, 2, NOW)).toBeNull();
    expect(urgenciaDoSaldo({ ...base, spend_days: 0, spend_last_7_days_micros: null }, 2, NOW)).toBeNull();
    expect(urgenciaDoSaldo({ ...base, available_basis: "meta_card", is_prepay: false, available_micros: 0 }, 2, NOW)).toBeNull();
    expect(urgenciaDoSaldo({ ...base, status: "desativada", available_micros: 0 }, 2, NOW)).toBeNull();
  });

  it("marca fotografia com mais de 24 horas", () => {
    expect(urgenciaDoSaldo({ ...base, captured_at: "2026-12-02T10:00:00Z" }, 2, NOW)?.desatualizado).toBe(true);
  });

  it("textos e ordem: sem saldo primeiro, depois quem acaba antes", () => {
    expect(textoUrgencia({ tipo: "sem_saldo", dias: 0, desatualizado: false })).toBe("Sem saldo");
    expect(textoUrgencia({ tipo: "acaba", dias: 0.4, desatualizado: false })).toBe("Acaba hoje");
    expect(textoUrgencia({ tipo: "acaba", dias: 1.6, desatualizado: false })).toBe("Acaba em 1 dia");
    const o = ordenarUrgentes([
      { client_name: "B", urgencia: { tipo: "acaba" as const, dias: 1.5, desatualizado: false } },
      { client_name: "A", urgencia: { tipo: "acaba" as const, dias: 0.5, desatualizado: false } },
      { client_name: "C", urgencia: { tipo: "sem_saldo" as const, dias: 0, desatualizado: false } },
    ]);
    expect(o.map((x) => x.client_name)).toEqual(["C", "A", "B"]);
  });
});

describe("horários do pop-up (Etapa 59)", () => {
  it("normaliza: descarta inválidos e repetidos, em ordem", () => {
    expect(normalizarHorarios(["15:00", "09:00", "9:00", "25:00", "09:00", " 12:30 "])).toEqual(["09:00", "12:30", "15:00"]);
  });

  it("horário vigente é o mais recente que já passou hoje (Brasília)", () => {
    const h = ["09:00", "15:00"];
    expect(horarioVigente(h, Date.parse("2026-12-04T11:00:00Z"))).toBeNull(); // 08:00
    expect(horarioVigente(h, Date.parse("2026-12-04T12:00:00Z"))).toBe(Date.parse("2026-12-04T12:00:00Z")); // 09:00
    expect(horarioVigente(h, NOW.getTime())).toBe(Date.parse("2026-12-04T12:00:00Z")); // 12:00 → vale o das 09:00
    expect(horarioVigente(h, Date.parse("2026-12-04T22:00:00Z"))).toBe(Date.parse("2026-12-04T18:00:00Z")); // 19:00 → 15:00
  });

  it("aparece de novo a cada horário até a pessoa ver; ver silencia até o próximo", () => {
    const v1 = Date.parse("2026-12-04T12:00:00Z");
    expect(precisaAvisar(null, null)).toBe(false);
    expect(precisaAvisar(v1, null)).toBe(true);
    expect(precisaAvisar(v1, "2026-12-04T12:30:00Z")).toBe(false); // viu depois das 09:00
    expect(precisaAvisar(Date.parse("2026-12-04T18:00:00Z"), "2026-12-04T12:30:00Z")).toBe(true); // chegou o das 15:00
  });
});
