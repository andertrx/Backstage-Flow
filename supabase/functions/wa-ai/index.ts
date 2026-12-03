/**
 * Edge Function: wa-ai (Tracking T5.6b) — uma vez por dia (03h de Brasília) a IA lê as conversas dos últimos 3 dias
 * ainda não lidas (T5.44, marca de leitura) e SUGERE onde pode ter havido venda. Quem confirma é o administrador, à mão.
 *
 *   run → agendador do banco (senha interna). Sem chave ou com a IA desligada, não faz nada.
 *
 * Guarda só a sugestão (cliente, final do número, nome, motivo curto). O texto da conversa nunca vai para log nem para a sugestão.
 */
import { z } from "npm:zod@4";
import { adminClient } from "../_shared/auth.ts";
import { AppError, handle, json } from "../_shared/http.ts";
import { recordError } from "../_shared/errorlog.ts";
import { askClaude, type BatchConversation, BATCH_SIZE, AUTO_HOURS, capNote, NIGHT_CAP, nextStep, parseVerdict, renderConversation, TIME_BUDGET_MS } from "./logic.ts";

// 02/12/2026: clientId + runId = análise na hora de UM cliente (botão); sem eles = rodada das 3h (todos).
// 03/12/2026: marca de leitura. Só lê conversa nova ou com mensagem nova (ou tudo, com "reavaliar"), no período pedido
// (3h: últimos 3 dias). Trabalha em rodadas: cada chamada para em ~90 s e continua numa nova pelo banco, até acabar
// ou chegar a 500 conversas (o resto fica para depois, com aviso).
const when = z.string().max(40).refine((v) => !Number.isNaN(Date.parse(v)));
const schema = z.object({
  action: z.literal("run"),
  clientId: z.guid().optional(),
  runId: z.guid().optional(),
  from: when.optional(),
  to: when.optional(),
  desde: when.optional(),
  reavaliar: z.boolean().optional(),
  total: z.number().int().min(0).max(100_000).optional(),
  sugestoes: z.number().int().min(0).max(100_000).optional(),
  round: z.number().int().min(0).max(1000).optional(),
});

Deno.serve(handle(async (req) => {
  const t0 = Date.now();
  const db = adminClient();
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new AppError(400, "INVALID_INPUT", "Pedido inválido.");
  const { data: ok } = await db.rpc("sync_cron_secret_ok", { p_secret: req.headers.get("x-cron-secret") ?? "" });
  if (!ok) throw new AppError(401, "UNAUTHENTICATED", "Acesso negado.");

  const p = parsed.data;
  const manual = !!(p.clientId && p.runId);
  const now = new Date();
  const state = {
    clientId: p.clientId, runId: p.runId,
    from: p.from ?? new Date(now.getTime() - AUTO_HOURS * 3600_000).toISOString(),
    to: p.to ?? now.toISOString(),
    desde: p.desde ?? now.toISOString(),
    reavaliar: p.reavaliar ?? false,
    total: p.total ?? 0, sugestoes: p.sugestoes ?? 0, round: p.round ?? 0,
  };
  const done = async (r: { erro: string | null }) => {
    if (manual) await db.rpc("wa_ai_manual_done", { p_run: state.runId, p: { analisadas: state.total, sugestoes: state.sugestoes, erro: r.erro ?? "" } });
  };

  const { data: cfg } = await db.from("wa_ai_settings").select("enabled, has_key, model").eq("id", true).maybeSingle();
  if (!cfg?.enabled || !cfg.has_key) {
    await done({ erro: "A IA de vendas está desligada." });
    return json(req, 200, { data: { analisadas: 0, motivo: "desligada" } });
  }
  const { data: apiKey } = await db.rpc("wa_ai_key_get");
  if (!apiKey) {
    await done({ erro: "A IA de vendas está sem chave." });
    return json(req, 200, { data: { analisadas: 0, motivo: "sem_chave" } });
  }

  const batchArgs = (limit: number) => ({ p: { client: state.clientId ?? "", from: state.from, to: state.to, reavaliar: state.reavaliar, desde: state.desde, limit } });
  const readBatch = async (limit: number) => {
    const { data, error } = await db.rpc("wa_ai_batch_v2", batchArgs(limit));
    if (error) {
      await done({ erro: "Não conseguimos ler as conversas." });
      throw new AppError(500, "DB_ERROR", "Não conseguimos ler as conversas.", error);
    }
    return data as { pendentes: number; lote: BatchConversation[] };
  };
  const timeUp = () => Date.now() - t0 > TIME_BUDGET_MS;

  let falha: string | null = null;
  let pendentes = 0;
  outer: while (!timeUp() && state.total < NIGHT_CAP) {
    const b = await readBatch(Math.min(BATCH_SIZE, NIGHT_CAP - state.total));
    pendentes = Number(b.pendentes) || 0;
    if (!b.lote.length) { pendentes = 0; break; }
    for (const conv of b.lote) {
      if (timeUp()) break outer;
      const res = await askClaude({ apiKey, model: cfg.model }, renderConversation(conv));
      if (!res.ok) {
        falha = res.auth ? "A chave da Anthropic foi recusada. Cole uma chave nova." : `A Anthropic respondeu com erro ${res.status}.`;
        break outer; // chave ruim ou serviço fora: não adianta insistir nas outras
      }
      state.total++;
      const verdict = parseVerdict(res.text);
      if (verdict) {
        const { data: r, error: e2 } = await db.rpc("wa_suggestion_add", {
          p: { connection_id: conv.connection_id, wa_hash: conv.wa_hash, push_name: conv.push_name, phone_tail: conv.phone_tail, reason: verdict.reason, confidence: verdict.confidence },
        });
        if (e2) await recordError({ source: "servidor", code: "WA_AI_SAVE_FAILED", technical: e2, context: { funcao: "wa-ai" } });
        else if (r === "criada") state.sugestoes++;
      }
      // Marca de leitura: sem ela a mesma conversa voltaria sem fim — então, se falhar, para.
      const { error: e3 } = await db.rpc("wa_ai_mark", { p: { connection_id: conv.connection_id, wa_hash: conv.wa_hash, last_at: conv.last_at } });
      if (e3) {
        await recordError({ source: "servidor", code: "WA_AI_MARK_FAILED", technical: e3, context: { funcao: "wa-ai" } });
        falha = "Não conseguimos marcar as conversas lidas.";
        break outer;
      }
    }
    if (manual) await db.rpc("wa_ai_manual_progress", { p_run: state.runId, p: { analisadas: state.total, sugestoes: state.sugestoes } });
  }
  if (!falha) pendentes = Number((await readBatch(1)).pendentes) || 0;

  const step = nextStep({ pendentes, total: state.total, round: state.round, falhou: !!falha });
  if (step === "continuar") {
    await db.rpc("wa_ai_continue", { p: { ...state, round: state.round + 1 } });
    return json(req, 200, { data: { analisadas: state.total, sugestoes: state.sugestoes, continua: true } });
  }
  const note = step === "teto" ? capNote(pendentes, manual) : null;
  // A situação geral da IA (Configurações) só muda com a rodada das 3h.
  if (manual) await done({ erro: falha });
  else await db.rpc("wa_ai_report", { p: { ok: !falha, count: state.sugestoes, error: falha ?? note } });
  return json(req, 200, { data: { analisadas: state.total, sugestoes: state.sugestoes, falha, sobrou: step === "teto" ? pendentes : 0 } });
}, "wa-ai"));
