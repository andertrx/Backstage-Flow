/**
 * Teste de navegador — Etapa 57: aba "Relacionamento" (gráfico do último contato com o cliente). Supabase SIMULADO.
 * Menu, saúde da carteira, filtros por cor e por nome, régua de dias (marcadores em ordem), tabela, tooltip, celular sem rolagem lateral,
 * tema escuro, Account Manager vê só o cliente dele e papel sem acesso à Central não abre.
 */
import { check, launch, login, mockSupabase, USER_ID } from "./support.mjs";

const day = 86_400_000;
const ago = (d) => new Date(Date.now() - d * day).toISOString();
const DESDE = new Date(Date.now() - 2 * 3600_000).toISOString();
const client = (id, name) => ({ id, name, company: null, cnpj: null, owner_name: null, phone: null, email: null, notes: null, status: "ativo",
  timezone: "America/Sao_Paulo", is_demo: false, created_at: "2026-01-01T00:00:00Z", updated_at: "", created_by: null });
const C = (n) => `e0000000-0000-4000-8000-00000000570${n}`;
const linha = (n, nome, o = {}) => ({ cliente_id: C(n), cliente_nome: nome, grupo_nome: `Grupo ${nome}`, ultima_voce_em: o.v ?? null, ultima_time_em: o.t ?? null, ultima_cliente_em: o.c ?? null, ultima_manual_em: o.m ?? null, ultima_crm_em: o.k ?? null, desde: DESDE });
function seed(db) {
  const nomes = ["Alfa Moda", "Beta Jeans", "Gama Kids", "Delta Motos", "Épsilon Casa", "Zeta Praia", "Eta Atacado", "Teta Sem Dado"];
  nomes.forEach((n, i) => db.clients.push(client(C(i + 1), n)));
  db.grupoContato = [
    linha(1, nomes[0], { v: ago(0.1) }),
    linha(2, nomes[1], { c: ago(1) }),
    linha(3, nomes[2], { k: ago(2) }),
    linha(4, nomes[3], { c: ago(3), v: ago(9) }),
    linha(5, nomes[4], { m: ago(4) }),
    linha(6, nomes[5], { c: ago(6) }),
    linha(7, nomes[6], { m: ago(30) }),
    linha(8, nomes[7]),
  ];
}

{
  const { browser, page, errors } = await launch();
  await page.setViewportSize({ width: 1366, height: 900 });
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  await login(page, "/");
  const item = page.getByRole("link", { name: "Relacionamento", exact: true });
  await item.first().waitFor();
  check(await item.count() >= 1, "o menu tem o item Relacionamento");
  await item.first().click();
  await page.getByTestId("relacionamento").waitFor();
  await page.getByTestId("rel-regua").waitFor();
  check(page.url().endsWith("/relacionamento"), "abre em /relacionamento");

  // Saúde da carteira
  check((await page.getByTestId("rel-em-dia").innerText()) === "3", "3 clientes em dia (verde)");
  const atencao = await page.getByTestId("rel-atencao").innerText();
  check(atencao.includes("4 clientes pedem atenção") && atencao.includes("2 sem contato há 5 dias ou mais"), `resumo de atenção (${atencao})`);
  for (const [c, n] of [["vermelho", "2"], ["amarelo", "2"], ["verde", "3"], ["sem_dado", "1"]]) {
    check((await page.getByTestId(`rel-filtro-${c}`).innerText()).includes(n), `legenda ${c}: ${n}`);
  }
  check(await page.getByTestId("barra-saude").count() === 1, "barra de saúde da carteira");

  // Régua: pior primeiro; o marcador do pior fica mais à direita que o do melhor
  const linhas = page.getByTestId("rel-linha");
  const ordem = await linhas.evaluateAll((els) => els.map((e) => e.getAttribute("data-cor")));
  check(JSON.stringify(ordem) === JSON.stringify(["vermelho", "vermelho", "amarelo", "amarelo", "sem_dado", "verde", "verde", "verde"]), `ordem: pior primeiro (${ordem})`);
  const x = async (i) => (await linhas.nth(i).getByTestId("rel-marcador").boundingBox()).x;
  const xs = [await x(0), await x(1), await x(2), await x(3)];
  check(xs[0] >= xs[1] && xs[1] > xs[2] && xs[2] >= xs[3], `quanto mais dias, mais à direita (${xs.map(Math.round)})`);
  const xVerde = await x(5);
  check(xs[3] > xVerde, "o amarelo fica à direita do verde");
  check((await linhas.nth(0).getByTestId("rel-texto").innerText()).includes("há 30 dias · informado à mão"), "o mais antigo diz 'há 30 dias · informado à mão'");
  check(await linhas.nth(4).getByTestId("rel-sem-dado").count() === 1, "sem informação: aviso no lugar do marcador");
  // Tooltip
  await linhas.nth(1).getByTestId("rel-marcador").hover();
  await page.getByRole("tooltip").first().waitFor({ state: "visible" });
  const tip = await linhas.nth(1).getByRole("tooltip").innerText();
  check(tip.includes("Zeta Praia") && tip.includes("Última mensagem") && tip.includes("cliente"), `tooltip com o detalhe (${tip.replace(/\n/g, " | ")})`);
  await page.screenshot({ path: "../../docs/etapa-57-relacionamento/57-relacionamento.png" });

  // Filtros
  await page.getByTestId("rel-filtro-vermelho").click();
  check(await linhas.count() === 2, "filtro vermelho: 2 clientes");
  await page.getByTestId("rel-limpar").click();
  check(await linhas.count() === 8, "limpar filtro volta aos 8");
  await page.getByTestId("rel-busca").fill("epsilon");
  check(await linhas.count() === 1 && (await linhas.first().innerText()).includes("Épsilon Casa"), "busca sem acento acha 'Épsilon Casa'");
  await page.getByTestId("rel-busca").fill("zzz");
  await page.getByTestId("rel-vazio").waitFor();
  await page.getByTestId("rel-busca").fill("");

  // Tabela
  await page.getByTestId("rel-vista-tabela").click();
  const t = page.getByTestId("rel-tabela-linha");
  await t.first().waitFor();
  check(await t.count() === 8, "tabela com os 8 clientes");
  const txt = await page.getByTestId("rel-tabela").innerText();
  check(/\d\d\/\d\d às \d\d:\d\d/.test(txt) && txt.includes("informado à mão") && txt.includes("aviso do CRM") && txt.includes("Sem contato") && txt.includes("Em dia"), "tabela mostra data e hora, quem (inclui \"aviso do CRM\") e a situação");
  await page.getByTestId("rel-vista-grafico").click();
  await page.getByTestId("rel-regua").waitFor();

  // Tema escuro
  await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: "../../docs/etapa-57-relacionamento/57-relacionamento-escuro.png" });
  await page.evaluate(() => { document.documentElement.dataset.theme = "light"; });

  // Dashboard compacto
  await page.goto(page.url().replace("/relacionamento", "/"));
  const card = page.getByTestId("ultimo-contato");
  await card.waitFor();
  check(await card.getByTestId("ultimo-contato-linha").count() === 5, "Dashboard: só os 5 há mais tempo sem contato");
  check((await card.innerText()).includes("de 8 clientes"), "Dashboard diz que são 5 de 8");
  await card.getByTestId("ultimo-contato-ver-tudo").click();
  await page.getByTestId("relacionamento").waitFor();
  check(errors.length === 0, `sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}
{
  // Celular
  const { browser, page, errors } = await launch();
  await page.setViewportSize({ width: 390, height: 844 });
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  await login(page, "/relacionamento");
  await page.getByTestId("rel-regua").waitFor();
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "celular: sem rolagem para o lado (gráfico)");
  await page.screenshot({ path: "../../docs/etapa-57-relacionamento/57-relacionamento-celular.png", fullPage: false });
  await page.getByTestId("rel-vista-tabela").click();
  await page.getByTestId("rel-tabela").waitFor();
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "celular: sem rolagem para o lado (tabela)");
  check(errors.length === 0, `sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}
{
  // Account Manager (papel Equipe): vê só o cliente dele
  const { browser, page } = await launch();
  const db = await mockSupabase(page, { role: "equipe" });
  seed(db);
  db.waAiAmClients = [C(6)];
  db.opsMembers[USER_ID] = { primary: null, secondary: [], job_title: "Account Manager", active: true, joins_meetings: true, permissions: ["ops.access"] };
  await login(page, "/relacionamento");
  await page.getByTestId("rel-regua").waitFor();
  const l = page.getByTestId("rel-linha");
  check(await l.count() === 1 && (await l.first().innerText()).includes("Zeta Praia"), "Account Manager vê só o cliente dele");
  await browser.close();
}
{
  // Sem acesso à Central: não abre
  const { browser, page } = await launch();
  const db = await mockSupabase(page, { role: "visualizador" });
  seed(db);
  await login(page, "/relacionamento");
  await page.waitForTimeout(1500);
  check(await page.getByTestId("rel-regua").count() === 0, "quem não é da Central não vê a régua");
  await browser.close();
}
console.log("\nRelacionamento (Etapa 57): tudo certo.");
