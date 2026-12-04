/**
 * Etapa 56 — Último contato com o cliente (grupos do WhatsApp). Regras da tela, testadas aqui.
 * Escala do Ander: até 2 dias verde · 3 ou 4 dias amarelo · 5 dias ou mais vermelho. Sem mensagem ainda: cinza.
 * Os dias contam pelo calendário de Brasília (ontem = 1 dia, mesmo que tenha sido há 10 horas).
 */
/**
 * "manual" = data informada à mão pelo Ander (ponto de partida; mensagens reais mais novas passam por cima).
 * "crm" = aviso/relatório que o próprio CRM Backstage Flow mandou no grupo (Etapa 60: conta como contato, mas fica identificado).
 * "externo" = contato fora do WhatsApp (ligação, reunião...) registrado à mão (Etapa 61).
 */
export type ContatoLado = "voce" | "time" | "cliente" | "crm" | "externo" | "manual";
export type ContatoCor = "verde" | "amarelo" | "vermelho" | "sem_dado";

export interface ContatoLinha {
  cliente_id: string;
  cliente_nome: string;
  grupo_nome: string | null;
  ultima_voce_em: string | null;
  ultima_time_em: string | null;
  ultima_cliente_em: string | null;
  ultima_manual_em?: string | null;
  /** Etapa 60: data do último aviso/relatório enviado pelo CRM no grupo. */
  ultima_crm_em?: string | null;
  /** Etapa 61: contato por fora do WhatsApp registrado à mão (data e tipo). */
  ultima_externo_em?: string | null;
  ultima_externo_tipo?: string | null;
  /** Etapa 58: nome cadastrado de quem da agência mandou a última mensagem (principal / time). Sem nome = não identificado. */
  ultima_voce_nome?: string | null;
  ultima_time_nome?: string | null;
  desde: string | null;
}

export interface ContatoResumo {
  ultima: string | null;
  lado: ContatoLado | null;
  dias: number | null;
  cor: ContatoCor;
  /** Etapa 58: nome de quem da agência mandou (quando cadastrado). */
  quem?: string | null;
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
export function resumoContato(l: Pick<ContatoLinha, "ultima_voce_em" | "ultima_time_em" | "ultima_cliente_em" | "ultima_manual_em" | "ultima_crm_em" | "ultima_externo_em" | "ultima_externo_tipo" | "ultima_voce_nome" | "ultima_time_nome">, now = Date.now()): ContatoResumo {
  // Em empate, vale a mensagem real; depois o aviso do CRM; a data informada à mão vem por último.
  const lados: [ContatoLado, string | null][] = [["voce", l.ultima_voce_em], ["time", l.ultima_time_em], ["cliente", l.ultima_cliente_em], ["externo", l.ultima_externo_em ?? null], ["crm", l.ultima_crm_em ?? null], ["manual", l.ultima_manual_em ?? null]];
  let best: [ContatoLado, string] | null = null;
  for (const [lado, at] of lados) if (at && (!best || Date.parse(at) > Date.parse(best[1]))) best = [lado, at];
  if (!best) return { ultima: null, lado: null, dias: null, cor: "sem_dado" };
  const dias = diasDesde(best[1], now);
  const quem = best[0] === "voce" ? l.ultima_voce_nome ?? null : best[0] === "time" ? l.ultima_time_nome ?? null : best[0] === "externo" ? tipoContatoTexto(l.ultima_externo_tipo) : null;
  return { ultima: best[1], lado: best[0], dias, cor: corDoContato(dias), ...(quem ? { quem } : {}) };
}

const ORDEM: Record<ContatoCor, number> = { vermelho: 0, amarelo: 1, sem_dado: 2, verde: 3 };

/** Vermelhos primeiro (os mais antigos no topo), depois amarelos, sem dado e verdes; empate por nome. */
export function ordenarContatos<T extends ContatoLinha>(linhas: readonly T[], now = Date.now()): (T & { resumo: ContatoResumo })[] {
  return linhas.map((l) => ({ ...l, resumo: resumoContato(l, now) })).sort((a, b) =>
    ORDEM[a.resumo.cor] - ORDEM[b.resumo.cor] || (b.resumo.dias ?? -1) - (a.resumo.dias ?? -1) || a.cliente_nome.localeCompare(b.cliente_nome, "pt-BR"));
}

/** Tipos de contato por fora do WhatsApp (Etapa 61). */
export const CONTATO_TIPOS = [
  { id: "ligacao", rotulo: "Ligação", texto: "ligação" },
  { id: "reuniao", rotulo: "Reunião", texto: "reunião" },
  { id: "presencial", rotulo: "Presencial", texto: "contato presencial" },
  { id: "email", rotulo: "E-mail", texto: "e-mail" },
  { id: "outro", rotulo: "Outro", texto: "contato por fora" },
] as const;
export type ContatoTipoId = (typeof CONTATO_TIPOS)[number]["id"];
/** "ligação", "reunião"... (texto curto para "há 1 dia · ligação"); null se o tipo não existe. */
export function tipoContatoTexto(id: string | null | undefined): string | null {
  return CONTATO_TIPOS.find((t) => t.id === id)?.texto ?? null;
}

/** Valor do campo "data e hora" (AAAA-MM-DDTHH:MM, horário de Brasília) → instante ISO. Brasília é UTC-3 o ano todo (sem horário de verão desde 2019). */
export function brasiliaParaIso(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const ms = Date.parse(`${local}:00-03:00`);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}
/** Agora, no formato do campo "data e hora" (horário de Brasília), para valor inicial e limite máximo. */
export function agoraBrasiliaLocal(now = Date.now()): string {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now));
  const g = (t: string) => f.find((p) => p.type === t)?.value ?? "";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

export const LADO_ROTULO: Record<ContatoLado, string> = { voce: "você", time: "time da agência", cliente: "cliente", crm: "aviso do CRM", externo: "contato por fora", manual: "informado à mão" };

/** Quem mandou, em palavras: o nome cadastrado quando houver ("Ander", "Ana (time)"); senão "você" / "time da agência" / "cliente". */
export function quemContato(r: Pick<ContatoResumo, "lado" | "quem">): string {
  if (!r.lado) return "";
  if (r.lado === "voce") return r.quem ?? LADO_ROTULO.voce;
  if (r.lado === "externo") return r.quem ?? LADO_ROTULO.externo;
  if (r.lado === "time") return r.quem ? `${r.quem} (time)` : LADO_ROTULO.time;
  return LADO_ROTULO[r.lado];
}

/** Texto curto: "hoje · você", "há 3 dias · cliente", "sem mensagem desde 03/12". */
export function textoContato(r: ContatoResumo, desde: string | null): string {
  if (r.dias == null || !r.lado) {
    return desde ? `sem mensagem desde ${new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit" }).format(new Date(desde))}` : "sem mensagem";
  }
  const quando = r.dias === 0 ? "hoje" : r.dias === 1 ? "ontem" : `há ${r.dias} dias`;
  return `${quando} · ${quemContato(r)}`;
}

/* ---------------- Etapa 57: régua de dias (gráfico da aba Relacionamento) ---------------- */

/** A régua vai de hoje (0) até 14 dias; passou disso, o marcador fica na ponta com "14+". */
export const REGUA_MAX_DIAS = 14;
const CELULAS = REGUA_MAX_DIAS + 1;

/** Posição do marcador na régua, em % da largura: cada dia ocupa uma célula igual e o marcador fica no meio dela. */
export function posicaoNaRegua(dias: number | null): { pct: number; alemDaPonta: boolean } | null {
  if (dias == null) return null;
  const d = Math.max(0, Math.round(dias));
  return { pct: ((Math.min(d, REGUA_MAX_DIAS) + 0.5) / CELULAS) * 100, alemDaPonta: d > REGUA_MAX_DIAS };
}

/** Faixas de fundo da régua (mesmos limites da escala de cores): verde 0–2, amarelo 3–4, vermelho 5 ou mais. */
export const REGUA_FAIXAS: readonly { cor: Exclude<ContatoCor, "sem_dado">; de: number; ate: number; rotulo: string }[] = [
  { cor: "verde", de: 0, ate: 2, rotulo: "Em dia" },
  { cor: "amarelo", de: 3, ate: 4, rotulo: "Atenção" },
  { cor: "vermelho", de: 5, ate: REGUA_MAX_DIAS, rotulo: "Sem contato" },
];
/** Largura e início de cada faixa, em %. */
export function faixaNaRegua(f: (typeof REGUA_FAIXAS)[number]): { left: number; width: number } {
  return { left: (f.de / CELULAS) * 100, width: ((f.ate - f.de + 1) / CELULAS) * 100 };
}

/** Marcas do eixo (dias) e onde ficam, em %. */
export const REGUA_MARCAS: readonly { dias: number; rotulo: string; pct: number }[] = [0, 2, 4, 6, 8, 10, 12, 14].map((d) => ({
  dias: d, rotulo: d === 0 ? "hoje" : d === REGUA_MAX_DIAS ? `${d}+` : String(d), pct: ((d + 0.5) / CELULAS) * 100,
}));

export type ContatoFiltro = ContatoCor | "todos";

export function contagemPorCor(linhas: readonly { resumo: { cor: ContatoCor } }[]): Record<ContatoCor, number> {
  const c: Record<ContatoCor, number> = { vermelho: 0, amarelo: 0, verde: 0, sem_dado: 0 };
  for (const l of linhas) c[l.resumo.cor]++;
  return c;
}

/** Filtro por cor e por nome (sem acento e sem diferenciar maiúsculas). */
export function filtrarContatos<T extends { cliente_nome: string; grupo_nome: string | null; resumo: { cor: ContatoCor } }>(linhas: readonly T[], cor: ContatoFiltro, busca: string): T[] {
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const q = norm(busca);
  return linhas.filter((l) => (cor === "todos" || l.resumo.cor === cor) && (!q || norm(l.cliente_nome).includes(q) || norm(l.grupo_nome ?? "").includes(q)));
}

/** "03/12 às 11:50" no horário de Brasília. */
export function dataHoraBr(iso: string): string {
  const f = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(iso));
  const g = (t: string) => f.find((p) => p.type === t)?.value ?? "";
  return `${g("day")}/${g("month")} às ${g("hour")}:${g("minute")}`;
}
