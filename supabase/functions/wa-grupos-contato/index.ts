/**
 * Edge Function: wa-grupos-contato (Etapa 56) — último contato com o cliente pelos grupos do WhatsApp da agência.
 *
 *   aviso (webhook) → o servidor de WhatsApp manda cada mensagem do número da agência (cabeçalho x-webhook-key, chave do cofre).
 *                     Só mensagens dos grupos ligados a clientes viram registro, e só data + lado (você / time / cliente).
 *                     Conversa particular, texto, nome e telefone são descartados aqui, nunca gravados nem enviados a log.
 *   situacao        → (senha interna) para onde o número da agência manda os avisos hoje (só domínio e caminho).
 *   ligar           → (senha interna) passa a mandar os avisos do número da agência para esta função.
 */
import { z } from "npm:zod@4";
import { adminClient } from "../_shared/auth.ts";
import { AppError, handle, json } from "../_shared/http.ts";
import { recordError } from "../_shared/errorlog.ts";
import { callGateway, type GatewayCfg } from "../wa-gateway/logic.ts";
import { eventosDeGrupo } from "./logic.ts";

const MAX_BYTES = 2_000_000;
const schema = z.object({ action: z.enum(["situacao", "ligar"]) });

async function gatewayCfg(db: ReturnType<typeof adminClient>): Promise<GatewayCfg | null> {
  const { data: c } = await db.rpc("wa_gateway_config_get");
  const g = (c ?? {}) as { base_url?: string | null; instance_name?: string; key?: string | null };
  return g.base_url && g.key ? { baseUrl: g.base_url, instance: g.instance_name ?? "backstage", key: g.key } : null;
}

/** Destino atual dos avisos: só ligado, domínio e caminho (sem consulta, sem chave). */
async function destinoAtual(cfg: GatewayCfg) {
  const wh = await callGateway(cfg, "GET", "/webhook/find/{instance}").catch(() => null);
  const w = (wh?.body ?? {}) as { enabled?: unknown; url?: unknown; events?: unknown; webhook?: { enabled?: unknown; url?: unknown; events?: unknown } };
  const ww = w.webhook ?? w;
  let destino: string | null = null;
  try { destino = typeof ww.url === "string" && ww.url ? (({ host, pathname }) => host + pathname)(new URL(ww.url)) : null; } catch { destino = "endereco_invalido"; }
  return { status: wh?.status ?? null, ligado: ww.enabled === true, destino, eventos: Array.isArray(ww.events) ? ww.events : null };
}

Deno.serve(handle(async (req) => {
  const db = adminClient();
  const chave = (req.headers.get("x-webhook-key") ?? "").trim();

  // 1) Aviso do servidor de WhatsApp
  if (chave) {
    const { data: ok } = await db.rpc("wa_grupo_contato_chave_ok", { p_key: chave });
    if (!ok) throw new AppError(401, "UNAUTHENTICATED", "Acesso negado.");
    const body = await req.text();
    if (new TextEncoder().encode(body).length > MAX_BYTES) return json(req, 200, { data: { registrados: 0, motivo: "grande_demais" } });
    let payload: unknown = null;
    try { payload = JSON.parse(body); } catch { return json(req, 200, { data: { registrados: 0 } }); }
    let registrados = 0;
    for (const ev of eventosDeGrupo(payload)) {
      const { data: r, error } = await db.rpc("wa_grupo_contato_registrar", { p: ev });
      if (error) { await recordError({ source: "servidor", code: "GRUPO_CONTATO_FALHOU", technical: error, context: { funcao: "wa-grupos-contato" } }); continue; }
      if (r === "voce" || r === "time" || r === "cliente") registrados++;
    }
    return json(req, 200, { data: { registrados } });
  }

  // 2) Ações internas (senha do agendador)
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new AppError(400, "INVALID_INPUT", "Pedido inválido.");
  const { data: okc } = await db.rpc("sync_cron_secret_ok", { p_secret: req.headers.get("x-cron-secret") ?? "" });
  if (!okc) throw new AppError(401, "UNAUTHENTICATED", "Acesso negado.");
  const cfg = await gatewayCfg(db);
  if (!cfg) return json(req, 200, { data: { motivo: "sem_configuracao" } });

  if (parsed.data.action === "situacao") return json(req, 200, { data: await destinoAtual(cfg) });

  // ligar: o número da agência passa a avisar esta função (só mensagens). Não mexe na conexão do WhatsApp.
  const antes = await destinoAtual(cfg);
  const { data: key } = await db.rpc("wa_grupo_contato_chave");
  if (!key) throw new AppError(500, "SEM_CHAVE", "A chave dos avisos não foi criada.");
  const url = `${Deno.env.get("SUPABASE_URL")}/functions/v1/wa-grupos-contato`;
  const headers = { "x-webhook-key": key as string };
  const events = ["MESSAGES_UPSERT"];
  let r = await callGateway(cfg, "POST", "/webhook/set/{instance}", { body: { webhook: { enabled: true, url, byEvents: false, base64: false, headers, events } } });
  if ([400, 404, 422].includes(r.status)) {
    r = await callGateway(cfg, "POST", "/webhook/set/{instance}", { body: { enabled: true, url, webhook_by_events: false, webhook_base64: false, headers, events } });
  }
  const depois = await destinoAtual(cfg);
  return json(req, 200, { data: { ok: r.status < 400, status: r.status, antes, depois } });
}, "wa-grupos-contato"));
