/** Teste de navegador — "Criar": um item só no menu; endereços antigos (inclusive o do Criador de Anúncios, removido em 30/11/2026) levam aos rascunhos. Supabase SIMULADO. */
import { BASE, check, launch, login, mockSupabase } from "./support.mjs";

const { browser, page, errors } = await launch();
await mockSupabase(page, { role: "admin" });
await login(page, "/criar-campanhas");
await page.waitForURL("**/criar/campanhas");
check(true, "/criar-campanhas antigo leva aos rascunhos");
const menu = await page.getByRole("navigation", { name: "Menu principal" }).first().innerText();
check(!/Criar campanhas|Criador de Anúncios/.test(menu) && /\bCriar\b/.test(menu), "o menu tem um item só: Criar");
check(await page.getByText("Criador de Anúncios").count() === 0, "o Criador de Anúncios não aparece mais");
for (const old of ["/criar/anuncios", "/criador-de-anuncios", "/criar"]) {
  await page.goto(`${BASE}${old}`);
  await page.waitForURL("**/criar/campanhas");
  check(true, `${old} leva aos rascunhos`);
}
check(errors.length === 0, `sem erros no console (${errors.join(" | ")})`);
await browser.close();

{
  const { browser: b2, page: p2 } = await launch();
  await mockSupabase(p2, { role: "visualizador" });
  await login(p2, "/");
  await p2.getByRole("navigation", { name: "Menu principal" }).first().waitFor();
  await p2.goto(`${BASE}/criar`);
  await p2.waitForTimeout(800);
  check(new URL(p2.url()).pathname === "/", "visualizador não entra em Criar");
  await b2.close();
}
console.log("OK: criar-unificado");
