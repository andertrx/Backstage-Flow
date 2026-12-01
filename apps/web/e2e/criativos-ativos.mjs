/**
 * Etapa 55.2 — Criativos ativos com o link do Instagram. Supabase SIMULADO; o servidor real é testado no Deno.
 */
import { BASE, check, launch, login, mockSupabase, SHOTS } from "./support.mjs";

const CLIENT = { id: "55555555-5555-4555-8555-555555555556", name: "Vonks", company: null, cnpj: null, owner_name: null, phone: null, email: null,
  notes: null, status: "ativo", timezone: "America/Sao_Paulo", is_demo: false, created_at: "2026-09-24T12:00:00Z", updated_at: "", created_by: null, excluded_at: null };
const ACCOUNT = { id: "a0000000-0000-4000-8000-000000000055", platform_id: "meta", external_id: "1238140437148137", client_id: CLIENT.id, connection_id: "c-meta", name: "CA - Vonks",
  currency: "BRL", timezone: "America/Sao_Paulo", status: "ativa", raw_status: "account_status=1", status_reason: null, business_name: "BM - Vonks", is_prepay: null,
  manager_customer_id: null, is_test_account: null, linked_at: "2026-09-25T00:00:00Z", details_updated_at: "2026-09-25T00:00:00Z", unlinked_at: null, assets: [] };

const { browser, page, errors } = await launch();
const db = await mockSupabase(page, { role: "admin" });
db.clients.push({ ...CLIENT });
db.adAccounts.push({ ...ACCOUNT });
db.campaigns.push({ id: "c5500000-0000-4000-8000-000000000001", ad_account_id: ACCOUNT.id, client_id: CLIENT.id, platform_id: "meta", external_id: "120250000000075", name: "STG | CP-7.5 | FORM | SITE | 02/09/2026", effective_status: "ACTIVE" });
db.campaigns.push({ id: "c5500000-0000-4000-8000-000000000002", ad_account_id: ACCOUNT.id, client_id: CLIENT.id, platform_id: "meta", external_id: "120250000000076", name: "STG | CP-04.2 | FORM | SITE | 12/06/2026", effective_status: "PAUSED" });
for (const [n, nome] of [[1, "CJ-01 | ATACADO"], [2, "CJ-02"], [3, "CJ-03"]]) {
  db.adGroups.push({ id: `g5500000-0000-4000-8000-00000000000${n}`, campaign_id: "c5500000-0000-4000-8000-000000000001", ad_account_id: ACCOUNT.id, client_id: CLIENT.id, platform_id: "meta", external_id: `12025000000010${n}`, name: nome, effective_status: "ACTIVE" });
}
await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
await login(page, "/criativos-ativos");
await page.getByRole("heading", { name: "Criativos ativos", level: 1 }).waitFor();
check(await page.getByText("Escolha a conta para ver os criativos ativos.").isVisible(), "pede a conta antes de buscar");
await page.getByLabel("Conta de anúncio (Meta)").selectOption(ACCOUNT.id);
await page.getByTestId("ca-resumo").waitFor();
check((await page.getByTestId("ca-resumo").innerText()).includes("6 anúncio(s) ativo(s) · 3 criativo(s) diferente(s)"), "resumo: anúncios ativos e criativos (um de cada)");
check((await page.getByTestId("ca-post").filter({ hasText: "[AD-11]" }).innerText()).includes("Mesmo criativo em mais 1 anúncio(s)"), "um de cada: o [AD-11] do CJ-03 (mesmo vídeo, outro post) fica junto, com um link só");
check(db.metaBuilder.activeCalls.at(-1).campaignId === null, "sem campanha escolhida: a conta toda");
const links = await page.getByTestId("ca-link").allInnerTexts();
check(links.length === 2 && links.every((l) => l.includes("instagram.com/p/")) && !links.some((l) => l.includes("facebook")), "só links do Instagram (nunca do Facebook)");
check(await page.getByText("2 anúncios usam o mesmo post").isVisible(), "anúncios com o mesmo post aparecem juntos");
check(await page.getByText("O Meta não devolveu o link deste post.").isVisible(), "post sem link é avisado, sem inventar");
check((await page.getByTestId("ca-sem-post").innerText()).includes("[AD-05] só Facebook"), "anúncio sem post no Instagram fica em lista separada");
await page.getByTestId("ca-copiar").click();
const copied = await page.evaluate(() => navigator.clipboard.readText());
check(copied === "[AD-9.1] 15/10/2026 (+1 anúncio): https://www.instagram.com/p/DgYHFx9AOjB/\n[AD-11]  BLACK | 15/11/2026: https://www.instagram.com/p/DfyG32cAJv1/", `copia um link por criativo, pronto para o WhatsApp (${JSON.stringify(copied)})`);
await page.getByTestId("ca-um-de-cada").uncheck();
check((await page.getByTestId("ca-resumo").innerText()).includes("4 post(s) no Instagram") && (await page.getByTestId("ca-link").count()) === 3, "desligando 'Um de cada': todos os posts");
await page.getByTestId("ca-um-de-cada").check();
await page.screenshot({ path: `${SHOTS}/55-2-criativos-ativos.png`, fullPage: true });
await page.getByLabel("Campanha", { exact: true }).selectOption("120250000000075");
await page.waitForFunction(() => document.querySelector('[data-testid="ca-resumo"]'));
await page.waitForTimeout(400);
check(db.metaBuilder.activeCalls.at(-1).campaignId === "120250000000075", "escolher a campanha busca só nela");

// 01/12: filtro de conjunto (na tela) e de situação da campanha
await page.getByLabel("Conjunto de anúncios").selectOption("120250000000102");
await page.waitForFunction(() => document.querySelector('[data-testid="ca-resumo"]')?.textContent?.startsWith("1 anúncio"));
check(await page.getByTestId("ca-post").count() === 1 && (await page.getByTestId("ca-post").innerText()).includes("CJ-02"), "conjunto escolhido: só os anúncios dele");
const camp = page.getByLabel("Campanha", { exact: true });
check((await camp.locator("option").allInnerTexts()).every((o) => !o.includes("CP-04.2")), "Campanhas ativas: a pausada não aparece");
await page.getByLabel("Situação da campanha").selectOption("desativadas");
check((await camp.locator("option").allInnerTexts()).some((o) => o.includes("CP-04.2")) && !(await camp.locator("option").allInnerTexts()).some((o) => o.includes("CP-7.5")), "Campanhas desativadas: só a pausada");
check(await page.getByText("Escolha a campanha desativada que você quer ver.").isVisible(), "desativadas: pede a campanha antes de buscar");
check(errors.length === 0, `sem erros no console (${errors.join(" | ")})`);
await browser.close();

{
  const { browser: b2, page: p2 } = await launch();
  await mockSupabase(p2, { role: "visualizador" });
  await login(p2, "/");
  await p2.getByRole("navigation", { name: "Menu principal" }).first().waitFor();
  await p2.goto(`${BASE}/criativos-ativos`);
  await p2.waitForTimeout(800);
  check(new URL(p2.url()).pathname === "/", "visualizador não entra em Criativos ativos");
  await b2.close();
}
console.log("criativos-ativos: ok");
