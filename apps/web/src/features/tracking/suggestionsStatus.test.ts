import { describe, expect, it } from "vitest";
import type { WaAiSettings, WaSuggestion, WhatsAppConnection } from "./api.ts";
import { suggestionsStatus } from "./suggestionsStatus.ts";

const conn = (over: Partial<WhatsAppConnection> = {}): WhatsAppConnection => ({
  id: "w1", container_id: "c1", phone_number_id: "", waba_id: null, has_app_secret: false, enabled: true, last_webhook_at: "2026-11-24T15:11:01Z",
  last_error_at: null, last_error_message: null, mode: "nao_oficial", display_phone: null, verified_name: null,
  store_messages: true, store_ack_at: "2026-11-08T12:00:00Z", ai_suggest: true, gateway_state: "conectado", ...over,
});
const settings = (over: Partial<WaAiSettings> = {}) => ({ enabled: true, has_key: true, key_updated_at: null, model: "x", last_run_at: null, last_run_ok: null, last_run_count: null, last_run_error: null, ...over }) as WaAiSettings;
const sug = (created_at: string, status: WaSuggestion["status"] = "confirmada") =>
  ({ id: created_at, client_id: "x", contact_id: null, push_name: null, phone_tail: null, day: created_at.slice(0, 10), reason: "", confidence: "alta", status, decided_at: null, expires_at: null, created_at }) as WaSuggestion;

describe("situação das vendas sugeridas (01/12/2026)", () => {
  it("caso da Prata e Pérola: IA ligada, WhatsApp desconectado desde 24/11, 4 confirmadas", () => {
    const r = suggestionsStatus([conn({ gateway_state: "desconectado" })], settings(), [sug("2026-11-24T06:07:07Z"), sug("2026-11-21T06:00:00Z")]);
    expect(r.parts).toEqual(["IA ligada", "WhatsApp desconectado (última mensagem recebida em 24/11)", "última sugestão em 24/11"]);
    expect(r.blocked).toBe(true);
  });
  it("tudo certo, com pendentes", () => {
    const r = suggestionsStatus([conn()], settings(), [sug("2026-11-30T06:00:00Z", "pendente")]);
    expect(r.parts).toEqual(["IA ligada", "WhatsApp conectado", "última sugestão em 30/11", "1 para conferir"]);
    expect(r.blocked).toBe(false);
  });
  it("explica o que falta: sem WhatsApp, sem guardar conversas, IA do cliente, IA geral, chave", () => {
    expect(suggestionsStatus([], settings(), []).parts[0]).toBe("Nenhum WhatsApp ligado neste cliente");
    expect(suggestionsStatus([conn({ store_messages: false })], settings(), []).parts[0]).toContain("Guardar as conversas");
    expect(suggestionsStatus([conn({ ai_suggest: false })], settings(), []).parts[0]).toBe("IA desligada para este cliente");
    expect(suggestionsStatus([conn()], settings({ enabled: false }), []).parts[0]).toContain("IA desligada no geral");
    expect(suggestionsStatus([conn()], settings({ has_key: false }), []).parts[0]).toContain("sem chave");
    expect(suggestionsStatus([conn()], null, []).parts).toEqual(["IA ligada", "WhatsApp conectado", "nenhuma sugestão ainda"]);
  });
});
