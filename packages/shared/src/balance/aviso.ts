// Etapa 59 — "Saldos acabando": quais contas precisam de cobrança e quando o pop-up aparece.
// Nada é inventado: sem saldo informado pela API não há previsão, e conta no cartão (sem dinheiro na conta) não entra.
import { assessBalance, type BalanceInput, describeForecast, type PaymentInput, paymentKind } from "./balance.ts";

export interface SaldoUrgencia {
  tipo: "sem_saldo" | "acaba";
  /** Dias de duração previstos (só em "acaba"). */
  dias: number | null;
  /** Fotografia do saldo com mais de 24 horas. */
  desatualizado: boolean;
}

/** Conta que precisa de cobrança: sem saldo, ou o saldo dura no máximo `diasAntes` dias no ritmo atual. null = em dia / sem como saber. */
export function urgenciaDoSaldo(b: BalanceInput & PaymentInput, diasAntes: number, now: Date = new Date()): SaldoUrgencia | null {
  if (b.status === "desativada") return null;
  if (paymentKind(b) === "cartao") return null;
  if (b.available_micros == null) return null;
  const a = assessBalance(b, now);
  if (b.available_micros <= 0) return { tipo: "sem_saldo", dias: 0, desatualizado: a.stale };
  if (a.forecastDays != null && a.forecastDays <= diasAntes) return { tipo: "acaba", dias: a.forecastDays, desatualizado: a.stale };
  return null;
}

export function textoUrgencia(u: SaldoUrgencia): string {
  if (u.tipo === "sem_saldo") return "Sem saldo";
  const d = u.dias ?? 0;
  return d < 1 ? "Acaba hoje" : `Acaba em ${describeForecast(d).replace("cerca de ", "")}`;
}

/** Sem saldo primeiro, depois os que acabam antes; empate por nome do cliente. */
export function ordenarUrgentes<T extends { urgencia: SaldoUrgencia; client_name: string }>(rows: readonly T[]): T[] {
  const peso = (u: SaldoUrgencia) => (u.tipo === "sem_saldo" ? -1 : u.dias ?? 0);
  return [...rows].sort((a, b) => peso(a.urgencia) - peso(b.urgencia) || a.client_name.localeCompare(b.client_name, "pt-BR"));
}

const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Horários "HH:MM" válidos, sem repetir e em ordem. Os inválidos são descartados. */
export function normalizarHorarios(h: readonly string[]): string[] {
  return [...new Set(h.map((x) => x.trim()).filter((x) => HORARIO.test(x)))].sort();
}

export const AVISO_PADRAO = { ligado: true, dias_antes: 2, horarios: ["09:00", "15:00"] } as const;

const TZ = "America/Sao_Paulo";
const parts = (ms: number) => {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms));
  const g = (t: string) => f.find((p) => p.type === t)?.value ?? "";
  return { dia: `${g("year")}-${g("month")}-${g("day")}`, hm: `${g("hour")}:${g("minute")}` };
};

/** O horário de aviso mais recente que já passou hoje (horário de Brasília), em ms. null = ainda não chegou o primeiro de hoje. */
export function horarioVigente(horarios: readonly string[], now: number = Date.now()): number | null {
  const { dia, hm } = parts(now);
  const passados = normalizarHorarios(horarios).filter((h) => h <= hm);
  const ultimo = passados[passados.length - 1];
  // Brasil não tem horário de verão desde 2019: Brasília é UTC-3 o ano todo.
  return ultimo ? Date.parse(`${dia}T${ultimo}:00-03:00`) : null;
}

/** O pop-up aparece se já passou um horário de aviso e a pessoa ainda não o viu depois dele (para alguma das contas urgentes). */
export function precisaAvisar(vigente: number | null, vistoEm: string | null | undefined): boolean {
  if (vigente == null) return false;
  return !vistoEm || Date.parse(vistoEm) < vigente;
}
