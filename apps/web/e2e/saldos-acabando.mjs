/**
 * Teste de navegador — Etapa 59: "Saldos acabando" no topo do Dashboard + pop-up de cobrança. Supabase SIMULADO.
 * Painel só com contas sem saldo / acabando (mais urgente primeiro), cartão não entra, pop-up por horário (some depois de "Entendi"),
 * configuração (admin/gestor), quem não é admin/gestor não configura, celular sem rolagem para o lado.
 */
import { check, launch, login, mockSupabase } from "./support.mjs";

const M = 1_000_000;
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const day = (o) => new Date(Date.parse(`${today}T00:00:00Z`) + o * 86_400_000).toISOString().slice(0, 10);
const C = (n) => `e0000000-0000-4000-8000-00000000590${n}`;
const A = (n) => `a0000000-0000-4000-8000-00000000590${n}`;
const client = (id, name) => ({ id, name, company: null, cnpj: null, owner_name: null, phone: null, email: null, notes: null, status: "ativo",
  timezone: "America/Sao_Paulo", is_demo: false, created_at: "2026-01-01T00:00:00Z", updated_at: "", created_by: null });

function seed(db) {
  const nomes = ["Acaba Logo", "Sem Saldo", "Em Dia", "No Cartão"];
  db.clients.push(...nomes.map((n, i) => client(C(i + 1), n)));
  db.adAccounts.push(...nomes.map((n, i) => ({ id: A(i + 1), platform_id: "meta", external_id: `59${i}`, client_id: C(i + 1), name: `Conta ${n}`, currency: "BRL", status: "ativa", unlinked_at: null })));
  const snap = (available, basis) => ({ currency: "BRL", available_micros: available, available_basis: basis, captured_at: new Date().toISOString(), issues: [] });
  db.snapshots[A(1)] = snap(150 * M, "meta_prepaid_balance"); // 150 ÷ 100/dia = 1,5 dia
  db.snapshots[A(2)] = snap(0, "meta_prepaid_balance");
  db.snapshots[A(3)] = snap(2000 * M, "meta_prepaid_balance");
  db.snapshots[A(4)] = snap(0, "meta_card");
  for (let i = 1; i <= 4; i++) {
    for (const o of [-1, -2]) db.metrics.push({ date: day(o), ad_account_id: A(i), level: "account", campaign_id: null, client_id: C(i), platform_id: "meta", currency: "BRL",
      spend_micros: 100 * M, impressions: 1000, clicks: 10, link_clicks: null, leads: null, messages: null, conversions: null, conversion_value_micros: null });
  }
  db.saldoAviso = { ligado: true, dias_antes: 2, horarios: ["00:00", "12:00"] }; // 00:00 já passou hoje: o pop-up tem que aparecer
}

{
  const { browser, page, errors } = await launch();
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  await login(page, "/");
  const painel = page.getByTestId("saldos-acabando");
  await painel.waitFor();
  const linhas = painel.getByTestId("saldo-linha");
  check(await linhas.count() === 2, "o painel lista só as 2 contas que precisam de cobrança (cartão e em dia ficam de fora)");
  const ordem = await linhas.evaluateAll((els) => els.map((e) => e.getAttribute("data-tipo")));
  check(ordem[0] === "sem_saldo" && ordem[1] === "acaba", `sem saldo primeiro, depois a que acaba (${ordem})`);
  const txt = await painel.innerText();
  check(txt.includes("Sem Saldo") && txt.includes("Acaba logo") === false && txt.includes("Acaba Logo") && txt.includes("Acaba em 1 dia"), "mostra o cliente e \"Acaba em 1 dia\"");
  check(!txt.includes("Em Dia") && !txt.includes("No Cartão"), "cliente em dia e cartão não aparecem");

  // Pop-up por horário
  const popup = page.getByTestId("saldo-popup");
  await popup.waitFor();
  check((await popup.innerText()).includes("2 clientes precisam de pagamento"), "o pop-up avisa os 2 clientes");
  await page.screenshot({ path: "../../docs/etapa-59-saldos-acabando/59-popup.png" });
  await page.getByTestId("saldo-popup-ok").click();
  await popup.waitFor({ state: "detached" });
  check(Object.keys(db.saldoVisto ?? {}).length === 2, "\"Entendi\" registra que a pessoa viu (por conta)");
  await page.reload();
  await page.getByTestId("saldos-acabando").waitFor();
  await page.waitForTimeout(800);
  check(await page.getByTestId("saldo-popup").count() === 0, "depois de ver, o pop-up não volta até o próximo horário");
  await page.screenshot({ path: "../../docs/etapa-59-saldos-acabando/59-painel.png" });

  // Configuração
  await page.getByTestId("saldos-configurar").click();
  const cfg = page.getByTestId("saldo-config");
  await cfg.getByTestId("saldo-config-horarios").fill("25:00");
  check(await cfg.getByTestId("saldo-config-salvar").isDisabled(), "horário inválido não deixa salvar");
  await cfg.getByTestId("saldo-config-dias").fill("25");
  await cfg.getByTestId("saldo-config-horarios").fill("08:30, 17:00");
  await cfg.getByTestId("saldo-config-salvar").click();
  await cfg.waitFor({ state: "detached" });
  check(db.saldoAviso.dias_antes === 25 && JSON.stringify(db.saldoAviso.horarios) === JSON.stringify(["08:30", "17:00"]), "a configuração é salva (dias e horários)");
  await page.getByTestId("saldos-acabando").locator('[data-testid="saldo-linha"]').nth(2).waitFor();
  check(await painel.getByTestId("saldo-linha").count() === 3, "com 25 dias de antecedência a conta \"Em Dia\" também entra");

  // Desligado: painel continua, sem pop-up
  db.saldoAviso = { ...db.saldoAviso, ligado: false, horarios: ["00:00"] };
  db.saldoVisto = {};
  await page.reload();
  await page.getByTestId("saldos-acabando").waitFor();
  await page.waitForTimeout(800);
  check(await page.getByTestId("saldo-popup").count() === 0 && (await page.getByTestId("saldos-acabando").innerText()).includes("desligado"), "com o aviso desligado o painel fica e o pop-up não aparece");

  // Celular
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByTestId("saldos-acabando").waitFor();
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "celular: sem rolagem para o lado");
  await page.screenshot({ path: "../../docs/etapa-59-saldos-acabando/59-celular.png" });
  check(errors.length === 0, `sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}

// Quem não é admin/gestor vê o painel mas não configura
{
  const { browser, page, errors } = await launch();
  const db = await mockSupabase(page, { role: "equipe" });
  seed(db);
  db.waAiAmClients = [C(1), C(2)];
  await login(page, "/");
  await page.getByTestId("saldos-acabando").waitFor().catch(() => {});
  const visivel = await page.getByTestId("saldos-acabando").count();
  check(visivel === 0 || (await page.getByTestId("saldos-configurar").count()) === 0, "quem não é admin/gestor não vê o botão de configurar");
  check(errors.length === 0, `equipe: sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}
console.log("\nSaldos acabando (Etapa 59): tudo certo.");
