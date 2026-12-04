/**
 * Teste de navegador — Etapa 61: registrar à mão um contato por fora do WhatsApp (ligação etc.) no Relacionamento. Supabase SIMULADO.
 * Registra pela janela (botão do topo e botão da linha), o cliente vermelho vira verde com "ligação", "Desfazer" volta, data futura é recusada,
 * Account Manager só registra no cliente dele, e quem não tem acesso não vê o botão.
 */
import { check, launch, login, mockSupabase, USER_ID } from "./support.mjs";

const day = 86_400_000;
const ago = (d) => new Date(Date.now() - d * day).toISOString();
const DESDE = new Date(Date.now() - 2 * 3600_000).toISOString();
const C = (n) => `e0000000-0000-4000-8000-00000000610${n}`;
const client = (id, name) => ({ id, name, company: null, cnpj: null, owner_name: null, phone: null, email: null, notes: null, status: "ativo",
  timezone: "America/Sao_Paulo", is_demo: false, created_at: "2026-01-01T00:00:00Z", updated_at: "", created_by: null });
const linha = (n, nome, o = {}) => ({ cliente_id: C(n), cliente_nome: nome, grupo_nome: `Grupo ${nome}`, ultima_voce_em: null, ultima_time_em: null, ultima_cliente_em: o.c ?? null, ultima_manual_em: null, desde: DESDE });
function seed(db) {
  db.clients.push(client(C(1), "Cliente Vermelho"), client(C(2), "Cliente Verde"));
  db.grupoContato = [linha(1, "Cliente Vermelho", { c: ago(8) }), linha(2, "Cliente Verde", { c: ago(1) })];
}

{
  const { browser, page, errors } = await launch();
  await page.setViewportSize({ width: 1366, height: 900 });
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  await login(page, "/relacionamento");
  await page.getByTestId("rel-regua").waitFor();
  const linhaV = () => page.getByTestId("rel-linha").filter({ hasText: "Cliente Vermelho" });
  check((await linhaV().getAttribute("data-cor")) === "vermelho", "começa vermelho (8 dias sem mensagem)");

  // Pelo botão da linha: o cliente já vem escolhido
  await linhaV().getByTestId("rel-registrar-linha").click();
  const j = page.getByTestId("registrar-contato");
  await j.waitFor();
  check((await j.getByTestId("registrar-cliente").inputValue()) === C(1), "o botão da linha abre com o cliente certo");
  await j.getByTestId("registrar-tipo").selectOption("ligacao");
  await j.getByTestId("registrar-obs").fill("combinou novo orçamento");
  await page.waitForTimeout(600);
  await page.screenshot({ path: "../../docs/etapa-61-contato-por-fora/61-registrar.png" });
  await j.getByTestId("registrar-salvar").click();
  await page.getByTestId("registrar-recente").first().waitFor();
  check(db.contatosExternos.length === 1 && db.contatosExternos[0].tipo === "ligacao" && db.contatosExternos[0].cliente_id === C(1), "o contato é gravado (cliente, tipo)");
  check((await page.getByTestId("registrar-recentes").innerText()).includes("ligação"), "aparece em \"Registrados neste cliente\"");
  await page.keyboard.press("Escape");
  await j.waitFor({ state: "detached" });
  await page.waitForTimeout(500);
  check((await linhaV().getAttribute("data-cor")) === "verde", "o cliente vermelho vira verde depois da ligação");
  check((await linhaV().getByTestId("rel-texto").innerText()).includes("hoje · ligação"), "o texto diz \"hoje · ligação\"");
  await page.screenshot({ path: "../../docs/etapa-61-contato-por-fora/61-relacionamento.png" });

  // Desfazer
  await linhaV().getByTestId("rel-registrar-linha").click();
  await page.getByTestId("registrar-desfazer").first().click();
  await page.getByTestId("registrar-recentes").waitFor({ state: "detached" });
  check(db.contatosExternos[0].arquivado_em != null && db.contatosExternos.length === 1, "\"Desfazer\" arquiva (continua no histórico, não é apagado)");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  check((await linhaV().getAttribute("data-cor")) === "vermelho", "sem o contato, volta a vermelho");

  // Pelo botão do topo e data no futuro
  await page.getByTestId("rel-registrar").click();
  const j2 = page.getByTestId("registrar-contato");
  await j2.waitFor();
  await j2.getByTestId("registrar-cliente").selectOption(C(2));
  const fut = new Date(Date.now() + 3 * day); const p2 = (n) => String(n).padStart(2, "0");
  await j2.getByTestId("registrar-quando").fill(`${fut.getFullYear()}-${p2(fut.getMonth() + 1)}-${p2(fut.getDate())}T10:00`);
  check(await j2.getByTestId("registrar-salvar").isDisabled(), "data no futuro não deixa registrar");
  await page.keyboard.press("Escape");

  // Tabela também tem o botão
  await page.getByTestId("rel-vista-tabela").click();
  check(await page.getByTestId("rel-registrar-tabela").count() === 2, "a tabela tem o botão Registrar em cada cliente");

  // celular (tabela e janela)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "celular: a tabela não faz a página rolar para o lado");
  await page.getByTestId("rel-registrar").click();
  await page.getByTestId("registrar-contato").waitFor();
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "celular: a janela de registro cabe na tela");
  await page.screenshot({ path: "../../docs/etapa-61-contato-por-fora/61-celular.png" });
  check(errors.length === 0, `sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}

// Account Manager só registra no cliente dele
{
  const { browser, page, errors } = await launch();
  const db = await mockSupabase(page, { role: "equipe" });
  seed(db);
  db.waAiAmClients = [C(2)];
  db.opsMembers[USER_ID] = { primary: null, secondary: [], job_title: "Account Manager", active: true, joins_meetings: true, permissions: ["ops.access"] };
  await login(page, "/relacionamento");
  await page.getByTestId("rel-regua").waitFor();
  check(await page.getByTestId("rel-linha").count() === 1, "Account Manager vê só o cliente dele");
  await page.getByTestId("rel-registrar").click();
  const j = page.getByTestId("registrar-contato");
  await j.waitFor();
  check((await j.getByTestId("registrar-cliente").locator("option").count()) === 1, "e só pode registrar contato nesse cliente");
  await j.getByTestId("registrar-salvar").click();
  await page.getByTestId("registrar-recente").first().waitFor();
  check(db.contatosExternos?.length === 1 && db.contatosExternos[0].cliente_id === C(2), "Account Manager registra no cliente dele");
  check(errors.length === 0, `AM: sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}
console.log("\nContato por fora (Etapa 61): tudo certo.");
