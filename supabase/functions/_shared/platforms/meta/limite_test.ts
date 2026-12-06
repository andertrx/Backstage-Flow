// Etapa 64 (R3): limite de tempo nas chamadas ao Meta e ao Google.
import { assert, assertEquals, assertRejects } from "jsr:@std/assert@1";
import { AppError, LIMITE_PLATAFORMA_MS, tempoEsgotado } from "../../http.ts";
import { graphGet, graphPostRaw } from "./client.ts";
import { search } from "../google/client.ts";

const timeoutErr = () => new DOMException("tempo esgotado", "TimeoutError");

Deno.test("limite: toda chamada ao Meta leva um sinal de tempo", async () => {
  const visto: { signal?: AbortSignal | null }[] = [];
  const fake = ((_u: string | URL | Request, init?: RequestInit) => { visto.push({ signal: init?.signal }); return Promise.resolve(new Response(JSON.stringify({ ok: 1 }))); }) as typeof fetch;
  assertEquals(await graphGet("me", {}, "tok", fake), { ok: 1 });
  await graphPostRaw("act_1/campaigns", { name: "x" }, "tok", fake);
  assertEquals(visto.length, 2);
  assert(visto.every((v) => v.signal instanceof AbortSignal), "chamada sem limite de tempo");
  assert(LIMITE_PLATAFORMA_MS >= 30_000 && LIMITE_PLATAFORMA_MS <= 120_000);
});

Deno.test("limite: Meta travado vira PLATFORM_UNAVAILABLE (mesma mensagem de antes)", async () => {
  const fake = (() => Promise.reject(timeoutErr())) as typeof fetch;
  const e = await assertRejects(() => graphGet("me", {}, "tok", fake), AppError);
  assertEquals(e.code, "PLATFORM_UNAVAILABLE");
});

Deno.test("limite: resposta do Meta cortada no meio é erro, nunca resposta vazia", async () => {
  const corpo = new ReadableStream({ start(c) { c.error(timeoutErr()); } });
  const fake = (() => Promise.resolve(new Response(corpo, { status: 200 }))) as typeof fetch;
  const e = await assertRejects(() => graphGet("act_1/insights", {}, "tok", fake), AppError);
  assertEquals(e.code, "PLATFORM_UNAVAILABLE");
});

Deno.test("limite: JSON inválido (sem ser tempo) continua como antes (objeto vazio)", async () => {
  const fake = (() => Promise.resolve(new Response("isto não é json", { status: 200 }))) as typeof fetch;
  assertEquals(await graphGet("me", {}, "tok", fake), {});
});

Deno.test("limite: Google travado vira PLATFORM_UNAVAILABLE", async () => {
  Deno.env.set("GOOGLE_ADS_DEVELOPER_TOKEN", "teste");
  const visto: { signal?: AbortSignal | null }[] = [];
  const fake = ((_u: string | URL | Request, init?: RequestInit) => { visto.push({ signal: init?.signal }); return Promise.reject(timeoutErr()); }) as typeof fetch;
  const e = await assertRejects(() => search("123", "SELECT campaign.id FROM campaign", { accessToken: "t", fetchImpl: fake }), AppError);
  assertEquals(e.code, "PLATFORM_UNAVAILABLE");
  assert(visto[0]?.signal instanceof AbortSignal);
});

Deno.test("tempoEsgotado reconhece só tempo/cancelamento", () => {
  assert(tempoEsgotado(timeoutErr()));
  assert(tempoEsgotado(new DOMException("x", "AbortError")));
  assert(!tempoEsgotado(new Error("outro")));
  assert(!tempoEsgotado(null));
});
