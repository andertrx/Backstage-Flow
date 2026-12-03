/**
 * Etapa 56 — Último contato com o cliente (grupos do WhatsApp). Regras da tela, testadas aqui.
 * Escala do Ander: até 2 dias verde · 3 ou 4 dias amarelo · 5 dias ou mais vermelho. Sem mensagem ainda: cinza.
 * Os dias contam pelo calendário de Brasília (ontem = 1 dia, mesmo que tenha sido há 10 horas).
 */
/** "manual" = data informada à mão pelo Ander (ponto de partida; mensagens reais mais novas passam por cima). */
export type ContatoLado = "voce" | "time" | "cliente" | "manual";
export type ContatoCor = "verde" | "amarelo" | "vermelho" | "sem_dado";

export interface ContatoLinha {
  cliente_id: string;
  cliente_nome: string;
  grupo_nome: string | null;
  ultima_voce_em: string | null;
  ultima_time_em: string | null;
  ultima_cliente_em: string | null;
  ultima_manual_em?: string | null;
  desde: string | null;
}

export interface ContatoResumo {
  ultima: string | null;
  lado: ContatoLado | null;
  dias: number | null;
  cor: ContatoCor;
}

const TZ = "America/Sao_Paulo";
const diaSP = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));

/** Dias de calendário (Brasília) entre a mensagem e agora. */
export function diasDesde(iso: string, now = Date.now()): number {
  const a = Date.parse(`${diaSP(Date.parse(iso))}T12:00:00Z`);
  const b = Date.parse(`${diaSP(now)}T12:00:00Z`);
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function corDoContato(dias: number | null): ContatoCor {
  if (dias == null) return "sem_dado";
  if (dias <= 2) return "verde";
  if (dias <= 4) return "amarelo";
  return "vermelho";
}

/** A mensagem mais recente de qualquer lado (você, time ou cliente) decide a cor; o lado diz quem mandou. */
export function resumoContato(l: Pick<ContatoLinha, "ultima_voce_em" | "ultima_time_em" | "ultima_cliente_em" | "ultima_manual_em">, now = Date.now()): ContatoResumo {
  // Em empate, vale a mensagem real (a data informada à mão vem por último).
  const lados: [ContatoLado, string | null][] = [["voce", l.ultima_voce_em], ["time", l.ultima_time_em], ["cliente", l.ultima_cliente_em], ["manual", l.ultima_manual_em ?? null]];
  let best: [ContatoLado, string] | null = null;
  for (const [lado, at] of lados) if (at && (!best || Date.parse(at) > Date.parse(best[1]))) best = [lado, at];
  if (!best) return { ultima: null, lado: null, dias: null, cor: "sem_dado" };
  const dias = diasDesde(best[1], now);
  return { ultima: best[1], lado: best[0], dias, cor: corDoContato(dias) };
}

const ORDEM: Record<ContatoCor, number> = { vermelho: 0, amarelo: 1, sem_dado: 2, verde: 3 };

/** Vermelhos primeiro (os mais antigos no topo), depois amarelos, sem dado e verdes; empate por nome. */
export function ordenarContatos<T extends ContatoLinha>(linhas: readonly T[], now = Date.now()): (T & { resumo: ContatoResumo })[] {
  return linhas.map((l) => ({ ...l, resumo: resumoContato(l, now) })).sort((a, b) =>
    ORDEM[a.resumo.cor] - ORDEM[b.resumo.cor] || (b.resumo.dias ?? -1) - (a.resumo.dias ?? -1) || a.cliente_nome.localeCompare(b.cliente_nome, "pt-BR"));
}

export const LADO_ROTULO: Record<ContatoLado, string> = { voce: "você", time: "time da agência", cliente: "cliente", manual: "informado à mão" };

/** Texto curto: "hoje · você", "há 3 dias · cliente", "sem mensagem desde 03/12". */
export function textoContato(r: ContatoResumo, desde: string | null): string {
  if (r.dias == null || !r.lado) {
    return desde ? `sem mensagem desde ${new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" }).format(new Date(desde))}` : "sem mensagem";
  }
  const quando = r.dias === 0 ? "hoje" : r.dias === 1 ? "ontem" : `há ${r.dias} dias`;
  return `${quando} · ${LADO_ROTULO[r.lado]}`;
}
