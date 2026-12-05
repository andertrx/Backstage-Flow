import { launch, login, mockSupabase, BASE } from "/home/user/Backstage-Flow/apps/web/e2e/support.mjs";
const { seedDemo } = await import("/home/user/Backstage-Flow/apps/web/src/demo/seed.ts");

const ROTAS = process.env.ROTAS ? process.env.ROTAS.split(",") : ["/", "/clientes", "/contas", "/campanhas", "/meta", "/painel", "/relacionamento", "/operacoes/tarefas", "/comercial", "/reunioes", "/contatos", "/envios", "/relatorios", "/monitoramento", "/inteligencia-resultados", "/alertas", "/tracking", "/configuracoes/usuarios"];
const RODADAS = Number(process.env.RODADAS ?? 3);

async function abrir(rota, frio) {
  const { browser, page } = await launch();
  await page.setViewportSize({ width: 1366, height: 900 });
  const db = await mockSupabase(page, { role: "admin" });
  const s = seedDemo();
  for (const [k, v] of Object.entries(s)) if (k !== "profiles") db[k] = v;
  await login(page, "/minha-conta");
  await page.waitForLoadState("networkidle");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  let api = [], js = 0, reqs = 0;
  page.on("request", (r) => { const u = r.url(); if (u.includes("/rest/v1/") || u.includes("/functions/v1/")) api.push(r.method() + " " + u.replace(/^.*?\/(rest|functions)\/v1\//, "") + " " + (r.postData() ?? "")); else if (u.startsWith(BASE)) reqs++; });
  page.on("response", async (r) => { if (r.url().endsWith(".js")) { try { js += (await r.body()).length; } catch {} } });
  await page.addInitScript(() => { window.__lt = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt += e.duration - 50; }).observe({ type: "longtask", buffered: true }); });
  if (frio) await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  else { await page.goto(`${BASE}/minha-conta`); await page.waitForLoadState("networkidle"); api = []; js = 0; reqs = 0; }
  const t0 = Date.now();
  if (frio) await page.goto(`${BASE}${rota}`);
  else { await page.evaluate(() => { window.__lt = 0; }); await page.locator(`nav a[href="${rota}"]`).first().click({ timeout: 5000 }).catch(async () => { await page.evaluate((r) => { history.pushState(null, "", r); dispatchEvent(new PopStateEvent("popstate")); }, rota); }); await page.waitForURL((u) => u.pathname === rota, { timeout: 5000 }).catch(() => {}); await page.waitForTimeout(30); }
  await page.waitForLoadState("networkidle").catch(() => {});
  const fim = Date.now() + 15000;
  while (Date.now() < fim) {
    const ocupado = await page.evaluate(() => document.querySelectorAll('.animate-pulse,[aria-busy="true"],[aria-label^="Carregando"]').length);
    if (!ocupado) break;
    await page.waitForTimeout(50);
  }
  const ms = Date.now() - t0;
  const lt = await page.evaluate(() => Math.round(window.__lt));
  const res = await page.evaluate(() => { const e = performance.getEntriesByType("resource").filter((r) => r.name.endsWith(".js")); return { n: performance.getEntriesByType("resource").filter((r) => !r.name.includes("/v1/")).length, kb: Math.round(e.reduce((a, r) => a + r.decodedBodySize, 0) / 1024), gz: Math.round(e.reduce((a, r) => a + r.encodedBodySize, 0) / 1024) }; });
  js = res.kb; reqs = res.n;
  const seen = new Map(); for (const c of api) seen.set(c, (seen.get(c) ?? 0) + 1);
  const rep = [...seen].filter(([, n]) => n > 1).map(([c, n]) => `${c.split(" ")[1].split("?")[0]}x${n}`);
  const erro = await page.locator("text=/Algo deu errado|Página não encontrada/").count();
  await browser.close();
  return { ms, lt, api: api.length, rep, js: Math.round(js / 1024), reqs, erro };
}

const med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
const out = [];
for (const rota of ROTAS) {
  const r = { rota, frio: [], nav: [], lt: [] }; let last;
  for (let i = 0; i < RODADAS; i++) { const f = await abrir(rota, true); r.frio.push(f.ms); r.lt.push(f.lt); last = f; const n = await abrir(rota, false); r.nav.push(n.ms); r.navApi = n.api; r.navRep = n.rep; r.navJs = n.js; }
  const linha = { rota, abrir_do_zero_ms: med(r.frio), navegar_ms: med(r.nav), travadas_ms: med(r.lt), chamadas_api: last.api, repetidas: last.rep.join(",") || "-", js_kb_abrir: last.js, js_kb_navegar: r.navJs, arquivos: last.reqs, erro: last.erro };
  out.push(linha); console.log(JSON.stringify(linha));
}
