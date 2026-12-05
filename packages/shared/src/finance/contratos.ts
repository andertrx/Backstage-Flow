// Etapa 63 — contratos e financeiro da agência. Regras puras (testadas): valores em reais e datas de vencimento.
// Este dinheiro é o que o cliente paga à agência; não se mistura com o saldo das contas de anúncio.

export type ContratoSituacao = "ativo" | "pausado" | "encerrado" | "substituido";

export const CONTRATO_SITUACAO_ROTULO: Record<ContratoSituacao, string> = {
  ativo: "Ativo", pausado: "Pausado", encerrado: "Encerrado", substituido: "Substituído",
};

/**
 * "3.500,00", "3500", "3500.5", "R$ 1.234,56" → número (2 casas). Inválido ou ≤ 0 → null.
 * Regra: se tem vírgula, ela é a casa decimal e os pontos são milhar; sem vírgula, um ponto com 1–2 casas no fim é decimal.
 */
export function parseValorBr(texto: string): number | null {
  const s = texto.replace(/[R$\s]/g, "");
  if (!/^[\d.,]+$/.test(s)) return null;
  let norm: string;
  if (s.includes(",")) {
    if ((s.match(/,/g) ?? []).length > 1) return null;
    norm = s.replace(/\./g, "").replace(",", ".");
  } else if (/\.\d{1,2}$/.test(s) && (s.match(/\./g) ?? []).length === 1) {
    norm = s;
  } else {
    norm = s.replace(/\./g, "");
  }
  const n = Number(norm);
  if (!Number.isFinite(n) || n <= 0 || n >= 10_000_000) return null;
  return Math.round(n * 100) / 100;
}

/** Próximo vencimento (AAAA-MM-DD) a partir de hoje: o dia do vencimento neste mês, ou no próximo se já passou. Dia 1–28. */
export function proximoVencimento(dia: number, hoje: string): string {
  const [y, m, d] = hoje.split("-").map(Number);
  let ano = y;
  let mes = m;
  if (d > dia) { mes += 1; if (mes > 12) { mes = 1; ano += 1; } }
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** Contrato com data de fim nos próximos `dias` dias (e sem renovação automática, ou com fim definido). */
export function venceEmBreve(fim: string | null, hoje: string, dias = 30): boolean {
  if (!fim) return false;
  const diff = (Date.parse(`${fim}T12:00:00Z`) - Date.parse(`${hoje}T12:00:00Z`)) / 86_400_000;
  return diff >= 0 && diff <= dias;
}
