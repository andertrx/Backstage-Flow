import { assertEquals } from "jsr:@std/assert@1";
import { caudaEquipe, diagnostico, ehAutomatico, ladoDe, lerMensagem, quando, registros, resumir, telefoneDe } from "./logic.ts";

const T = Date.UTC(2026, 11, 3, 12, 0, 0);
const s = (ms: number) => Math.floor(ms / 1000);
const msg = (o: Record<string, unknown>) => {
  const { key, ...rest } = o as { key?: Record<string, unknown> };
  return { messageTimestamp: s(T), messageType: "conversation", message: { conversation: "texto secreto" }, ...rest, key: { id: "X", remoteJid: "1203@g.us", fromMe: false, ...(key ?? {}) } };
};

Deno.test("lê os formatos do servidor (v2 com records, v1 lista) e datas em segundos, texto ou {low}", () => {
  assertEquals(registros({ messages: { total: 1, records: [1] } }), [1]);
  assertEquals(registros([1, 2]), [1, 2]);
  assertEquals(registros(null), []);
  assertEquals(quando(s(T)), T);
  assertEquals(quando(String(s(T))), T);
  assertEquals(quando({ low: s(T), high: 0 }), T);
  assertEquals(quando("x"), null);
});

Deno.test("quem mandou: telefone só do formato @s.whatsapp.net; @lid não traz telefone", () => {
  assertEquals(telefoneDe("556799998888@s.whatsapp.net"), "556799998888");
  assertEquals(telefoneDe("12345678901234@lid", "556799998888:12@s.whatsapp.net"), "556799998888");
  assertEquals(telefoneDe("12345678901234@lid"), null);
});

Deno.test("mensagens que não são conversa não contam (reação, aviso técnico, entrou no grupo)", () => {
  assertEquals(lerMensagem(msg({ messageType: "reactionMessage" })), null);
  assertEquals(lerMensagem(msg({ messageType: "protocolMessage" })), null);
  assertEquals(lerMensagem({ key: { fromMe: false }, messageTimestamp: s(T), messageStubType: 27 }), null);
  assertEquals(lerMensagem(msg({ messageType: "imageMessage" }))?.tipo, "imageMessage");
});

Deno.test("lado: você (número da agência), time (número cadastrado) ou cliente", () => {
  const equipe = new Set([caudaEquipe("+55 (67) 9 9111-2222")]);
  assertEquals(ladoDe({ at: T, fromMe: true, phone: null, tipo: "conversation" }, equipe), "voce");
  assertEquals(ladoDe({ at: T, fromMe: false, phone: "5567991112222", tipo: "conversation" }, equipe), "time");
  assertEquals(ladoDe({ at: T, fromMe: false, phone: "5511900001111", tipo: "conversation" }, equipe), "cliente");
  assertEquals(ladoDe({ at: T, fromMe: false, phone: null, tipo: "conversation" }, equipe), "cliente");
});

Deno.test("relatório automático (saiu até 3 min do envio registrado) não conta; mensagem do cliente nunca é automática", () => {
  assertEquals(ehAutomatico({ at: T, fromMe: true, phone: null, tipo: "conversation" }, [T + 60_000]), true);
  assertEquals(ehAutomatico({ at: T, fromMe: true, phone: null, tipo: "conversation" }, [T + 10 * 60_000]), false);
  assertEquals(ehAutomatico({ at: T, fromMe: false, phone: null, tipo: "conversation" }, [T]), false);
});

Deno.test("resumo: última de cada lado, sem os relatórios automáticos, e nada de texto", () => {
  const equipe = new Set([caudaEquipe("5567991112222")]);
  const recs = [
    msg({ key: { fromMe: true }, messageTimestamp: s(T) }), // relatório automático
    msg({ key: { fromMe: true }, messageTimestamp: s(T - 2 * 86400_000) }),
    msg({ key: { participant: "5567991112222@s.whatsapp.net" }, messageTimestamp: s(T - 86400_000) }),
    msg({ key: { participant: "5511900001111@s.whatsapp.net" }, messageTimestamp: s(T - 3 * 86400_000) }),
    msg({ key: { participant: "5511900001111@s.whatsapp.net" }, messageType: "reactionMessage", messageTimestamp: s(T) }),
  ];
  const r = resumir(recs, equipe, [T + 30_000]);
  assertEquals(r, { voce: T - 2 * 86400_000, time: T - 86400_000, cliente: T - 3 * 86400_000, lidas: 4, automaticas: 1 });
  assertEquals(JSON.stringify(r).includes("secreto"), false);
});

Deno.test("diagnóstico só com números e formatos, sem texto nem telefone", () => {
  const d = diagnostico([msg({ key: { fromMe: true } }), msg({ key: { participant: "123@lid" } }), msg({ key: { participant: "5511900001111@s.whatsapp.net" } })]);
  assertEquals(d.formatos, { eu: 1, codigo_interno: 1, telefone: 1 });
  assertEquals(JSON.stringify(d).includes("5511900001111") || JSON.stringify(d).includes("secreto"), false);
});

Deno.test("aviso do WhatsApp: só mensagens de grupo, sem texto; particular e outros eventos são descartados", async () => {
  const { eventosDeGrupo } = await import("./logic.ts");
  const grupo = msg({ key: { remoteJid: "120363111111111111@g.us", participant: "5511900001111@s.whatsapp.net" } });
  const particular = msg({ key: { remoteJid: "5511900001111@s.whatsapp.net" } });
  const r = eventosDeGrupo({ event: "messages.upsert", instance: "backstage", data: grupo });
  assertEquals(r, [{ grupo_id: "120363111111111111@g.us", at: new Date(Math.floor(T / 1000) * 1000).toISOString(), from_me: false, cauda: "00001111" }]);
  assertEquals(eventosDeGrupo({ event: "MESSAGES_UPSERT", data: [grupo, particular] }).length, 1);
  assertEquals(eventosDeGrupo({ event: "messages.upsert", data: particular }), []);
  assertEquals(eventosDeGrupo({ event: "connection.update", data: grupo }), []);
  assertEquals(eventosDeGrupo({ event: "messages.upsert", data: msg({ key: { remoteJid: "120363111111111111@g.us" }, messageType: "reactionMessage" }) }), []);
  assertEquals(JSON.stringify(r).includes("secreto") || JSON.stringify(r).includes("5511900001111"), false);
});
