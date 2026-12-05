import { describe, expect, it } from "vitest";
import { parseValorBr, proximoVencimento, venceEmBreve } from "./contratos.ts";

describe("contratos (Etapa 63)", () => {
  it("lê valores em reais em vários formatos", () => {
    expect(parseValorBr("3.500,00")).toBe(3500);
    expect(parseValorBr("R$ 1.234,56")).toBe(1234.56);
    expect(parseValorBr("3500")).toBe(3500);
    expect(parseValorBr("3500.5")).toBe(3500.5);
    expect(parseValorBr("1.500")).toBe(1500);
    expect(parseValorBr("0")).toBeNull();
    expect(parseValorBr("abc")).toBeNull();
    expect(parseValorBr("1,2,3")).toBeNull();
    expect(parseValorBr("")).toBeNull();
  });

  it("próximo vencimento: este mês se ainda não passou, senão o próximo (vira o ano)", () => {
    expect(proximoVencimento(10, "2026-12-05")).toBe("2026-12-10");
    expect(proximoVencimento(10, "2026-12-10")).toBe("2026-12-10");
    expect(proximoVencimento(5, "2026-12-06")).toBe("2027-01-05");
    expect(proximoVencimento(28, "2026-02-27")).toBe("2026-02-28");
  });

  it("vence em breve: fim nos próximos 30 dias", () => {
    expect(venceEmBreve("2026-12-20", "2026-12-05")).toBe(true);
    expect(venceEmBreve("2027-02-01", "2026-12-05")).toBe(false);
    expect(venceEmBreve("2026-12-01", "2026-12-05")).toBe(false);
    expect(venceEmBreve(null, "2026-12-05")).toBe(false);
  });
});
