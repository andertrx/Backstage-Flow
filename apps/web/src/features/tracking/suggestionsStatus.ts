import type { WaAiSettings, WaSuggestion, WhatsAppConnection } from "./api.ts";

const FORA = new Set(["desconectado", "aguardando_leitura", "erro"]);
const dia = (iso: string) => new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date(iso));

export interface SuggestionsStatus {
  /** Partes da linha, na ordem: IA, WhatsApp, última sugestão. */
  parts: string[];
  /** true quando algo impede a IA de sugerir (mostra em âmbar). */
  blocked: boolean;
}

/**
 * 01/12/2026 (pedido do Ander): linha de situação das "Vendas sugeridas pela IA" de UM cliente, para ficar claro
 * por que não chegou sugestão nova (IA desligada, WhatsApp desconectado, sem conversa nova...).
 * `settings` = null quando a pessoa não pode ler a configuração geral (aí essa parte não aparece).
 */
export function suggestionsStatus(conns: WhatsAppConnection[], settings: WaAiSettings | null | undefined, suggestions: WaSuggestion[]): SuggestionsStatus {
  const parts: string[] = [];
  let blocked = false;
  const ativas = conns.filter((c) => c.enabled);
  const comIa = ativas.filter((c) => c.store_messages && c.store_ack_at && c.ai_suggest);
  if (ativas.length === 0) {
    parts.push("Nenhum WhatsApp ligado neste cliente");
    blocked = true;
  } else if (comIa.length === 0) {
    parts.push(ativas.some((c) => c.store_messages && c.store_ack_at) ? "IA desligada para este cliente" : "\"Guardar as conversas\" desligado (a IA precisa dele)");
    blocked = true;
  } else if (settings && !settings.enabled) {
    parts.push("IA desligada no geral (Configurações → IA de vendas sugeridas)");
    blocked = true;
  } else if (settings && !settings.has_key) {
    parts.push("IA sem chave (Configurações → IA de vendas sugeridas)");
    blocked = true;
  } else {
    parts.push("IA ligada");
  }

  const alvo = comIa.length ? comIa : ativas;
  if (alvo.length) {
    const fora = alvo.filter((c) => c.mode === "nao_oficial" && FORA.has(c.gateway_state ?? ""));
    if (fora.length === alvo.length) {
      const desde = fora.map((c) => c.last_webhook_at).filter((x): x is string => !!x).sort().at(-1);
      parts.push(desde ? `WhatsApp desconectado (última mensagem recebida em ${dia(desde)})` : "WhatsApp desconectado");
      blocked = true;
    } else {
      parts.push("WhatsApp conectado");
    }
  }

  const ultima = suggestions.map((s) => s.created_at).sort().at(-1);
  const pendentes = suggestions.filter((s) => s.status === "pendente").length;
  parts.push(ultima ? `última sugestão em ${dia(ultima)}` : "nenhuma sugestão ainda");
  if (pendentes) parts.push(`${pendentes} para conferir`);
  return { parts, blocked };
}
