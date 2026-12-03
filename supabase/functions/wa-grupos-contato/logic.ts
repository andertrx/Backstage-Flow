/**
 * Etapa 56 — Último contato com o cliente (grupos do WhatsApp). Regras puras, testáveis sem banco nem internet.
 *
 * Lê as últimas mensagens de cada grupo ligado a um cliente e guarda SÓ: quando foi a última mensagem de cada lado
 * ("voce" = número da agência; "time" = números da equipe cadastrados; "cliente" = qualquer outro participante).
 * Texto, nome e telefone de quem mandou NUNCA saem daqui (nem para log). Relatórios automáticos (wa_disparos) não contam.
 */

export type Lado = "voce" | "time" | "cliente";

/** Tipos de mensagem que não são conversa (avisos técnicos, reações, votos de enquete, chaves de grupo). */
const NAO_CONTA = new Set([
  "protocolMessage", "senderKeyDistributionMessage", "reactionMessage", "pollUpdateMessage", "messageContextInfo",
  "ephemeralMessage", "keepInChatMessage", "pinInChatMessage", "editedMessage",
]);

/** Janela para reconhecer um relatório automático: a mensagem nossa saiu até 3 min antes/depois do envio registrado. */
export const JANELA_AUTOMATICO_MS = 3 * 60_000;

export interface MensagemGrupo {
  at: number; // ms
  fromMe: boolean;
  /** Dígitos do telefone de quem mandou, quando o servidor informa (ex.: 5567...); null se só vier um código interno (@lid). */
  phone: string | null;
  tipo: string;
}

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** O servidor (estilo Evolution) devolve { messages: { records: [...] } } (v2) ou uma lista (v1). */
export function registros(body: unknown): unknown[] {
  if (Array.isArray(body)) return body;
  const b = obj(body);
  const m = b && (obj(b.messages) ?? null);
  if (m && Array.isArray(m.records)) return m.records;
  if (b && Array.isArray(b.messages)) return b.messages as unknown[];
  if (b && Array.isArray(b.records)) return b.records as unknown[];
  return [];
}

/** Data da mensagem em ms: segundos (número, texto ou {low, high}). */
export function quando(v: unknown): number | null {
  let s: number | null = null;
  if (typeof v === "number") s = v;
  else if (typeof v === "string" && /^\d{9,13}$/.test(v)) s = Number(v);
  else if (obj(v) && typeof obj(v)!.low === "number") s = (obj(v)!.low as number) >>> 0;
  if (s == null || !Number.isFinite(s) || s <= 0) return null;
  return s > 1e12 ? s : s * 1000;
}

/** Dígitos do telefone a partir de "5567...@s.whatsapp.net" (o formato "@lid" não traz telefone). */
export function telefoneDe(...jids: unknown[]): string | null {
  for (const j of jids) {
    if (typeof j !== "string") continue;
    const m = /^(\d{8,15})(?::\d+)?@s\.whatsapp\.net$/.exec(j);
    if (m) return m[1];
  }
  return null;
}

/** Uma mensagem do servidor → só o que interessa (sem texto). Mensagem que não é conversa → null. */
export function lerMensagem(r: unknown): MensagemGrupo | null {
  const o = obj(r);
  if (!o) return null;
  const key = obj(o.key) ?? {};
  const at = quando(o.messageTimestamp);
  if (at == null) return null;
  const msg = obj(o.message);
  const tipo = typeof o.messageType === "string" ? o.messageType : (msg ? Object.keys(msg).find((k) => k !== "messageContextInfo") ?? "" : "");
  if (!tipo || NAO_CONTA.has(tipo)) return null;
  if (o.messageStubType != null && !msg) return null; // aviso do sistema ("fulano entrou no grupo")
  const fromMe = key.fromMe === true;
  const phone = fromMe ? null : telefoneDe(key.participantAlt, key.participantPn, o.participantAlt, o.senderPn, key.participant, o.participant);
  return { at, fromMe, phone, tipo };
}

/** Os números da equipe chegam do banco só como os 8 últimos dígitos (o suficiente para reconhecer, sem guardar o número inteiro). */
export const caudaEquipe = (phone: string) => phone.replace(/\D/g, "").slice(-8);

/** Quem mandou: você (número da agência), time (número da equipe cadastrado) ou cliente (qualquer outro). */
export function ladoDe(m: MensagemGrupo, equipe: ReadonlySet<string>): Lado {
  if (m.fromMe) return "voce";
  if (m.phone && equipe.has(caudaEquipe(m.phone))) return "time";
  return "cliente";
}

/** A mensagem nossa saiu junto com um relatório automático (wa_disparos.enviado_em)? Então não conta. */
export function ehAutomatico(m: MensagemGrupo, enviosAutomaticos: readonly number[]): boolean {
  return m.fromMe && enviosAutomaticos.some((t) => Math.abs(t - m.at) <= JANELA_AUTOMATICO_MS);
}

export interface ResumoGrupo {
  voce: number | null;
  time: number | null;
  cliente: number | null;
  /** Mensagens lidas (para diagnóstico) e quantas foram ignoradas por serem relatório automático. */
  lidas: number;
  automaticas: number;
}

/** Última mensagem de cada lado, sem contar relatórios automáticos. */
export function resumir(records: unknown[], equipe: ReadonlySet<string>, enviosAutomaticos: readonly number[]): ResumoGrupo {
  const r: ResumoGrupo = { voce: null, time: null, cliente: null, lidas: 0, automaticas: 0 };
  for (const raw of records) {
    const m = lerMensagem(raw);
    if (!m) continue;
    r.lidas++;
    if (ehAutomatico(m, enviosAutomaticos)) { r.automaticas++; continue; }
    const lado = ladoDe(m, equipe);
    if (r[lado] == null || m.at > (r[lado] as number)) r[lado] = m.at;
  }
  return r;
}

/** Diagnóstico sem dado pessoal: formato de quem mandou ("eu", "telefone", "codigo_interno", "nenhum") e tipos. */
export function diagnostico(records: unknown[]): { total: number; conversa: number; formatos: Record<string, number>; tipos: Record<string, number>; mais_recente: number | null } {
  const formatos: Record<string, number> = {};
  const tipos: Record<string, number> = {};
  let conversa = 0;
  let mais = null as number | null;
  for (const raw of records) {
    const m = lerMensagem(raw);
    if (!m) continue;
    conversa++;
    const key = obj(obj(raw)?.key) ?? {};
    const f = m.fromMe ? "eu" : m.phone ? "telefone" : typeof key.participant === "string" && key.participant.endsWith("@lid") ? "codigo_interno" : "nenhum";
    formatos[f] = (formatos[f] ?? 0) + 1;
    tipos[m.tipo] = (tipos[m.tipo] ?? 0) + 1;
    if (mais == null || m.at > mais) mais = m.at;
  }
  return { total: records.length, conversa, formatos, tipos, mais_recente: mais };
}

/** Estrutura de uma resposta sem nenhum valor: só nomes de campos, tipos e tamanhos de listas (para diagnóstico). */
export function forma(v: unknown, nivel = 0): unknown {
  if (Array.isArray(v)) return { lista: v.length, item: v.length && nivel < 3 ? forma(v[0], nivel + 1) : null };
  const o = obj(v);
  if (o) {
    if (nivel >= 3) return "objeto";
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(o).slice(0, 25)) out[k] = forma(o[k], nivel + 1);
    return out;
  }
  if (typeof v === "boolean") return v; // configurações (sim/não) podem aparecer
  return typeof v;
}

/** Uma mensagem de grupo pronta para o banco: só grupo, data, se foi o número da agência e os 8 últimos dígitos de quem mandou. */
export interface EventoGrupo { grupo_id: string; at: string; from_me: boolean; cauda: string | null }

const GRUPO = /^[0-9A-Za-z._-]{5,60}@g\.us$/;

/**
 * Aviso (webhook) do servidor de WhatsApp → mensagens de GRUPO, sem texto. Conversas particulares e outros eventos são descartados aqui.
 * Formatos aceitos: { data: {...} }, { data: [...] } e { data: { messages: [...] } }.
 */
export function eventosDeGrupo(payload: unknown): EventoGrupo[] {
  const p = obj(payload);
  if (!p) return [];
  const ev = typeof p.event === "string" ? p.event.toLowerCase().replace(/_/g, ".") : "";
  if (ev && ev !== "messages.upsert") return [];
  const d = p.data;
  const lista: unknown[] = Array.isArray(d) ? d : obj(d) && Array.isArray(obj(d)!.messages) ? (obj(d)!.messages as unknown[]) : d ? [d] : [];
  const out: EventoGrupo[] = [];
  for (const raw of lista.slice(0, 200)) {
    const key = obj(obj(raw)?.key);
    const jid = key && typeof key.remoteJid === "string" ? key.remoteJid : "";
    if (!GRUPO.test(jid)) continue;
    const m = lerMensagem(raw);
    if (!m) continue;
    out.push({ grupo_id: jid, at: new Date(m.at).toISOString(), from_me: m.fromMe, cauda: m.phone ? caudaEquipe(m.phone) : null });
  }
  return out;
}
