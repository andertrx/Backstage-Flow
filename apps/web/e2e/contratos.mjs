/**
 * Teste de navegador — Etapa 63.1: contrato do cliente com a agência (aba "Contrato" na ficha, só o administrador). Supabase SIMULADO.
 * Cadastra (valor em formato brasileiro), troca (o antigo vai para o histórico), pausa/retoma, encerra com motivo,
 * confere que nada é apagado, que valor inválido é recusado e que quem não é administrador não vê a aba.
 */
import { check, launch, login, mockSupabase } from "./support.mjs";

const C = "e0000000-0000-4000-8000-000000006301";
const client = { id: C, name: "Cliente Contrato", company: null, cnpj: null, owner_name: null, phone: null, email: null, notes: null, status: "ativo",
  timezone: "America/Sao_Paulo", is_demo: false, created_at: "2026-01-01T00:00:00Z", updated_at: "", created_by: null };
const txt = async (l) => (await l.textContent()).replace(/\s+/g, " ");
const DOCS = "../../docs/etapa-63-contratos-e-financeiro";

{
  const { browser, page, errors } = await launch();
  await page.setViewportSize({ width: 1366, height: 900 });
  const db = await mockSupabase(page, { role: "admin" });
  db.clients.push(client);
  await login(page, `/clientes/${C}`);
  await page.getByTestId("client-tab-contrato").click();
  await page.getByTestId("contrato-tab").waitFor();
  check(await page.getByTestId("contrato-novo").isVisible(), "sem contrato: aparece \"Cadastrar contrato\"");

  // Cadastrar
  await page.getByTestId("contrato-novo").click();
  const f = page.getByTestId("contrato-form");
  await f.waitFor();
  await f.getByTestId("contrato-fee-input").fill("abc");
  await f.getByTestId("contrato-salvar").click();
  check((await f.getByRole("alert").textContent()).includes("valor mensal"), "valor inválido é recusado com explicação");
  await f.getByTestId("contrato-fee-input").fill("3.500,00");
  await f.getByTestId("contrato-dia").selectOption("10");
  await f.getByTestId("contrato-inicio").fill("2026-11-01");
  await f.getByTestId("contrato-fim").fill("2026-12-20");
  await f.getByLabel("Como reajusta (opcional)").fill("IPCA anual");
  check((await txt(f)).includes("R$ 3.500,00 por mês"), "mostra o valor entendido (R$ 3.500,00 por mês)");
  await page.screenshot({ path: `${DOCS}/63.1-cadastrar.png` });
  await f.getByTestId("contrato-salvar").click();
  await f.waitFor({ state: "detached" });
  const v = page.getByTestId("contrato-vigente");
  await v.waitFor();
  check(db.contratos.length === 1 && db.contratos[0].fee_mensal === 3500 && db.contratos[0].dia_vencimento === 10 && db.contratos[0].moeda === "BRL", "gravado: R$ 3.500, dia 10, BRL");
  check((await txt(v.getByTestId("contrato-fee"))).includes("R$ 3.500,00"), "o card mostra o fee mensal");
  check((await txt(v)).includes("Todo dia 10") && (await txt(v)).includes("Próximo:"), "mostra o vencimento e o próximo");
  check((await txt(v)).includes("Vence em menos de 30 dias"), "fim próximo ganha o aviso \"Vence em menos de 30 dias\"");
  await page.screenshot({ path: `${DOCS}/63.1-contrato.png` });

  // Trocar: o antigo vai para o histórico
  await v.getByTestId("contrato-trocar").click();
  await f.waitFor();
  check((await f.getByTestId("contrato-fee-input").inputValue()) === "3.500,00", "trocar já vem com os dados atuais");
  await f.getByTestId("contrato-fee-input").fill("4200");
  await f.getByTestId("contrato-fim").fill("");
  await f.getByTestId("contrato-salvar").click();
  await f.waitFor({ state: "detached" });
  await page.getByTestId("contrato-historico").waitFor();
  check(db.contratos.length === 2 && db.contratos[0].situacao === "substituido" && db.contratos[1].situacao === "ativo", "o antigo vira \"Substituído\" (não é apagado)");
  check((await txt(v.getByTestId("contrato-fee"))).includes("R$ 4.200,00"), "o novo valor passa a valer");
  check((await page.getByTestId("contrato-historico-item").first().textContent()).includes("Substituído"), "o histórico mostra a versão anterior");

  // Pausar e retomar
  await v.getByTestId("contrato-pausar").click();
  await page.locator('[data-testid="contrato-vigente"][data-situacao="pausado"]').waitFor();
  check(db.contratos[1].situacao === "pausado", "pausar marca como pausado");
  await v.getByTestId("contrato-pausar").click();
  await page.locator('[data-testid="contrato-vigente"][data-situacao="ativo"]').waitFor();
  check(db.contratos[1].situacao === "ativo", "retomar volta a ativo");

  // Encerrar: pede motivo
  await v.getByTestId("contrato-encerrar").click();
  const e = page.getByTestId("contrato-encerrar-form");
  await e.waitFor();
  await e.getByTestId("contrato-encerrar-confirmar").click();
  check((await e.getByRole("alert").textContent()).includes("motivo"), "encerrar sem motivo é recusado");
  await e.getByTestId("contrato-motivo").selectOption("outra_agencia");
  await page.screenshot({ path: `${DOCS}/63.1-encerrar.png` });
  await e.getByTestId("contrato-encerrar-confirmar").click();
  await e.waitFor({ state: "detached" });
  await page.getByTestId("contrato-novo").waitFor();
  check(db.contratos.length === 2 && db.contratos[1].situacao === "encerrado" && db.contratos[1].motivo_saida_id === "outra_agencia", "encerrado com o motivo, nada apagado");
  check((await page.getByTestId("contrato-historico").textContent()).includes("Foi para outra agência"), "o histórico mostra o motivo da saída");
  await page.screenshot({ path: `${DOCS}/63.1-historico.png`, fullPage: true });

  // Celular
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "celular: a aba cabe na tela");
  check(errors.length === 0, `sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}

// Quem não é administrador não vê a aba (e o banco recusa)
for (const role of ["gestor", "visualizador"]) {
  const { browser, page, errors } = await launch();
  const db = await mockSupabase(page, { role });
  db.clients.push(client);
  await login(page, `/clientes/${C}`);
  await page.getByText("Cliente Contrato").first().waitFor();
  await page.waitForTimeout(400);
  check(await page.getByTestId("client-tab-contrato").count() === 0, `${role}: não vê a aba Contrato`);
  check(errors.length === 0, `${role}: sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}
console.log("\nContratos (Etapa 63.1): tudo certo.");
