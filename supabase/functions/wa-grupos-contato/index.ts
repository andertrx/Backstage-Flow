/**
 * Edge Function: wa-grupos-contato (Etapa 56) — último contato com o cliente pelos grupos do WhatsApp.
 *
 *   diagnostico → (senha interna) lê as últimas mensagens de alguns grupos e devolve SÓ números (quantas, de que formato,
 *                 a data mais recente). Não grava nada. Serve para conferir se o servidor de WhatsApp guarda as mensagens dos grupos.
 *
 * Nada de texto, nome ou telefone sai desta função nem vai para log.
 */
import { z } from "npm:zod@4";
import { adminClient } from "../_shared/auth.ts";
import { AppError, handle, json } from "../_shared/http.ts";
import { callGateway, type GatewayCfg } from "../wa-gateway/logic.ts";
import { diagnostico, forma, registros } from "./logic.ts";

const schema = z.object({ action: z.literal("diagnostico"), grupos: z.number().int().min(1).max(5).optional() });

Deno.serve(handle(async (req) => {
  const db = adminClient();
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new AppError(400, "INVALID_INPUT", "Pedido inválido.");
  const { data: ok } = await db.rpc("sync_cron_secret_ok", { p_secret: req.headers.get("x-cron-secret") ?? "" });
  if (!ok) throw new AppError(401, "UNAUTHENTICATED", "Acesso negado.");

  const { data: c } = await db.rpc("wa_gateway_config_get");
  const g = (c ?? {}) as { base_url?: string | null; instance_name?: string; key?: string | null };
  if (!g.base_url || !g.key) return json(req, 200, { data: { motivo: "sem_configuracao" } });
  const cfg: GatewayCfg = { baseUrl: g.base_url, instance: g.instance_name ?? "backstage", key: g.key };

  const { data: grupos, error } = await db.from("wa_grupos").select("grupo_id").is("desvinculado_em", null).order("created_at").limit(parsed.data.grupos ?? 3);
  if (error) throw new AppError(500, "DB_ERROR", "Não conseguimos ler os grupos.", error);

  const out: unknown[] = [];
  // Configurações do servidor (ignorar grupos? guardar mensagens?) — só sim/não e nomes de campos.
  const settings = await callGateway(cfg, "GET", "/settings/find/{instance}").catch(() => null);
  out.push({ configuracoes: settings ? { status: settings.status, forma: forma(settings.body) } : "falhou" });
  // Para onde este número já manda avisos (webhook)? Só: ligado ou não, o domínio de destino e os nomes dos eventos.
  const wh = await callGateway(cfg, "GET", "/webhook/find/{instance}").catch(() => null);
  const w = (wh?.body ?? {}) as { enabled?: unknown; url?: unknown; events?: unknown; webhook?: { enabled?: unknown; url?: unknown; events?: unknown } };
  const ww = w.webhook ?? w;
  let host: string | null = null;
  try { host = typeof ww.url === "string" && ww.url ? new URL(ww.url).host : null; } catch { host = "endereco_invalido"; }
  out.push({ webhook: wh ? { status: wh.status, ligado: ww.enabled === true, destino: host, eventos: Array.isArray(ww.events) ? ww.events : null } : "falhou" });
  // Existe alguma mensagem guardada nesta instância? (sem filtro; só a forma e a contagem)
  const todas = await callGateway(cfg, "POST", "/chat/findMessages/{instance}", { body: { page: 1, offset: 5, limit: 5 }, timeoutMs: 30_000 }).catch(() => null);
  out.push({ todas_as_mensagens: todas ? { status: todas.status, forma: forma(todas.body), lidas: registros(todas.body).length } : "falhou" });
  for (const [i, gr] of (grupos ?? []).entries()) {
    try {
      const r = await callGateway(cfg, "POST", "/chat/findMessages/{instance}", {
        body: { where: { key: { remoteJid: gr.grupo_id } }, page: 1, offset: 50, limit: 50 },
        timeoutMs: 30_000,
      });
      out.push({ grupo: i + 1, status: r.status, forma: i === 0 ? forma(r.body) : undefined, ...diagnostico(registros(r.body)) });
    } catch (e) {
      out.push({ grupo: i + 1, erro: e instanceof Error ? e.message : "falhou" });
    }
  }
  return json(req, 200, { data: { grupos: out } });
}, "wa-grupos-contato"));
