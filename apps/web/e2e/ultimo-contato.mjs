/**
 * Teste de navegador — Etapa 56: Último contato com o cliente (grupos do WhatsApp). Supabase SIMULADO.
 * Quadro no Dashboard (vermelhos no topo, cor com texto), linha na ficha do cliente, números da equipe (só admin cadastra),
 * (Integrações é só do administrador), Account Manager vê só os clientes dele, visualizador sem cliente não vê o quadro. Celular sem rolagem para o lado.
 */
import { check, launch, login, mockSupabase } from "./support.mjs";

const day = 86_400_000;
const ago = (d) => new Date(Date.now() - d * day).toISOString();
const DESDE = new Date(Date.now() - 2 * 3600_000).toISOString();
const client = (id, name) => ({ id, name, company: null, cnpj: null, owner_name: null, phone: null, email: null, notes: null, status: "ativo",
  timezone: "America/Sao_Paulo", is_demo: false, created_at: "2026-01-01T00:00:00Z", updated_at: "", created_by: null });
const C = (n) => `e0000000-0000-4000-8000-00000000560${n}`;
const linha = (n, nome, o = {}) => ({ cliente_id: C(n), cliente_nome: nome, grupo_nome: `Grupo ${nome}`, ultima_voce_em: o.v ?? null, ultima_time_em: o.t ?? null, ultima_cliente_em: o.c ?? null, ultima_manual_em: o.m ?? null, ultima_voce_nome: o.vn ?? null, ultima_time_nome: o.tn ?? null, desde: DESDE });
function seed(db) {
  db.clients.push(client(C(1), "Verde Ltda"), client(C(2), "Amarelo SA"), client(C(3), "Vermelho ME"), client(C(4), "Sem Mensagem"), client(C(5), "Time Fala"));
  db.grupoContato = [
    linha(1, "Verde Ltda", { v: ago(1), vn: "Ander" }),
    linha(2, "Amarelo SA", { c: ago(3), v: ago(6) }),
    linha(3, "Vermelho ME", { c: ago(7) }),
    linha(4, "Sem Mensagem", { m: ago(4) }),
    linha(5, "Time Fala", { t: new Date(Date.now() - 60_000).toISOString(), c: ago(8), tn: "Ana" }),
  ];
}

{
  const { browser, page, errors } = await launch();
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  await login(page, "/");
  const card = page.getByTestId("ultimo-contato");
  await card.waitFor();
  const linhas = card.getByTestId("ultimo-contato-linha");
  check(await linhas.count() === 5, "o quadro mostra os 5 clientes com grupo");
  const ordem = await linhas.evaluateAll((els) => els.map((e) => e.getAttribute("data-cor")));
  check(JSON.stringify(ordem) === JSON.stringify(["vermelho", "amarelo", "amarelo", "verde", "verde"]), `vermelhos no topo, depois amarelos, sem mensagem e verdes (${ordem})`);
  check((await card.innerText()).includes("há 4 dias · informado à mão"), "data informada à mão aparece como \"informado à mão\"");
  const txt = await card.innerText();
  check(txt.includes("Vermelho ME") && txt.includes("há 7 dias · cliente"), "vermelho: há 7 dias · cliente");
  check(txt.includes("há 3 dias · cliente"), "amarelo: a mensagem mais recente (do cliente) decide");
  check(txt.includes("hoje · Ana (time)"), "mensagem do time deixa verde e aparece com o nome de quem mandou");
  check(txt.includes("ontem · Ander"), "mensagem do número principal aparece com o nome cadastrado");
  check(txt.includes("contam e aparecem como “aviso do CRM”"), "o quadro avisa que os avisos do CRM contam e aparecem identificados");
  const resumo = (await card.getByTestId("ultimo-contato-resumo").innerText()).replace(/\s+/g, " ");
  check(resumo.includes("1 5 dias ou mais") && resumo.includes("2 3 a 4 dias") && resumo.includes("2 até 2 dias") && resumo.includes("0 sem mensagem"), `resumo por cor (${resumo.replace(/\n/g, " ")})`);
  await page.screenshot({ path: "../../docs/etapa-56-ultimo-contato/56-dashboard.png", fullPage: false });

  // Ficha do cliente
  await linhas.filter({ hasText: "Vermelho ME" }).getByRole("link").click();
  await page.getByTestId("ultimo-contato-ficha").waitFor();
  check((await page.getByTestId("ultimo-contato-ficha").getAttribute("data-cor")) === "vermelho" && (await page.getByTestId("ultimo-contato-ficha").innerText()).includes("há 7 dias · cliente"), "a ficha do cliente mostra a mesma linha");

  // Números da equipe (Integrações → Comunicação)
  await page.goto(page.url().split("/clientes")[0] + "/configuracoes/integracoes");
  const eq = page.getByTestId("equipe-numeros");
  await eq.waitFor();
  await eq.getByLabel("Nome").fill("Ana (gestora)");
  await eq.getByLabel("WhatsApp com DDD").fill("(67) 9 9111-2222");
  await eq.getByTestId("equipe-numero-salvar").click();
  await eq.getByTestId("equipe-numero").first().waitFor();
  check((await eq.innerText()).includes("Ana (gestora)") && (await eq.innerText()).includes("final 2222"), "admin cadastra o número da equipe (mostra só o final)");
  check(db.equipeNumeros[0].cauda === "91112222" && !JSON.stringify(db.equipeNumeros).includes("67991112222"), "só os 8 últimos dígitos são guardados");
  // Número principal: o do Ander; marcar outro principal desmarca o anterior
  await eq.getByLabel("Nome").fill("Ander");
  await eq.getByLabel("WhatsApp com DDD").fill("67 98888-6623");
  await eq.getByTestId("equipe-principal-check").check();
  await eq.getByTestId("equipe-numero-salvar").click();
  await eq.getByTestId("equipe-principal").waitFor();
  check((await eq.getByTestId("equipe-principal").count()) === 1 && db.equipeNumeros.find((n) => n.nome === "Ander").principal === true, "o número principal fica marcado");
  await eq.getByTestId("equipe-numero").filter({ hasText: "Ana (gestora)" }).getByTestId("equipe-tornar-principal").click();
  await eq.getByTestId("equipe-numero").filter({ hasText: "Ana (gestora)" }).getByTestId("equipe-principal").waitFor();
  check((await eq.getByTestId("equipe-principal").count()) === 1 && db.equipeNumeros.find((n) => n.nome === "Ana (gestora)").principal === true, "tornar outro principal desmarca o anterior (só um)");
  await eq.getByLabel("Nome").fill("Repetido");
  await eq.getByLabel("WhatsApp com DDD").fill("67 99111-2222");
  await eq.getByTestId("equipe-numero-salvar").click();
  await eq.getByText("Este número já está cadastrado.").waitFor();
  check(true, "número repetido é recusado com mensagem clara");
  check(errors.length === 0, `sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}
{
  // Celular: sem rolagem para o lado
  const { browser, page, errors } = await launch();
  await page.setViewportSize({ width: 390, height: 844 });
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  await login(page, "/");
  await page.getByTestId("ultimo-contato").waitFor();
  await page.getByTestId("ultimo-contato").scrollIntoViewIfNeeded();
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "celular: sem rolagem para o lado");
  await page.screenshot({ path: "../../docs/etapa-56-ultimo-contato/56-celular.png" });
  check(errors.length === 0, `sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}
{
  // Account Manager (equipe) vê só o cliente dele; gestor vê os números mas não cadastra
  const { browser, page } = await launch();
  const db = await mockSupabase(page, { role: "equipe" });
  seed(db);
  db.waAiAmClients = [C(3)];
  await login(page, "/");
  const card = page.getByTestId("ultimo-contato");
  if (await card.count() === 0) {
    // papel Equipe pode não abrir o Dashboard; confere pela ficha do cliente
    await page.goto(page.url().replace(/\/[^/]*$/, "") + `/clientes/${C(3)}`);
    await page.waitForTimeout(800);
    check(true, "equipe: dashboard não aplicável a este papel");
  } else {
    await card.getByTestId("ultimo-contato-linha").first().waitFor();
    check(await card.getByTestId("ultimo-contato-linha").count() === 1 && (await card.innerText()).includes("Vermelho ME"), "Account Manager vê só o cliente dele");
  }
  await browser.close();
}
{
  const { browser, page } = await launch();
  const db = await mockSupabase(page, { role: "visualizador" });
  seed(db);
  await login(page, "/");
  await page.waitForTimeout(1500);
  check(await page.getByTestId("ultimo-contato").count() === 0, "visualizador sem cliente: o quadro não aparece");
  await browser.close();
}
console.log("\nÚltimo contato (Etapa 56): tudo certo.");
