/**
 * Teste de navegador — Tracking T5.6: Vendas sugeridas pela IA (08/11/2026).
 * Admin configura a IA (chave só no cofre, nunca volta à tela), a lista mostra o que a IA sugeriu, "Houve venda" e "Descartar"
 * guardam a decisão (some em 30 dias), gestor vê mas não configura a IA, visualizador não vê nada. Supabase SIMULADO.
 */
import { check, launch, login, mockSupabase } from "./support.mjs";

const CLI = "e0000000-0000-4000-8000-000000005601";
const client = (id, name) => ({ id, name, company: null, cnpj: null, owner_name: null, phone: null, email: null, notes: null, status: "ativo",
  timezone: "America/Sao_Paulo", is_demo: false, created_at: "2026-01-01T00:00:00Z", updated_at: "", created_by: null });
const today = new Date().toISOString().slice(0, 10);
const sug = (id, extra = {}) => ({ id, client_id: CLI, contact_id: null, push_name: "João", phone_tail: "8888", day: today, reason: "Cliente enviou o comprovante do PIX.",
  confidence: "alta", status: "pendente", decided_at: null, expires_at: null, created_at: new Date().toISOString(), ...extra });
function seed(db) {
  db.clients.push(client(CLI, "Loja Atacado"));
  db.trackingContainers.push({ id: "t-cont", client_id: CLI, name: "loja.com.br", public_key: "bf_0123456789abcdef01234567", allowed_domains: ["loja.com.br"],
    status: "ativo", test_mode: false, consent_mode: "nao_exigir", retention_days: 180, created_at: "2026-10-01T00:00:00Z", rules_version: null });
  db.waSuggestions.push(sug("s1"), sug("s2", { push_name: "Ana", phone_tail: "1234", reason: "Atendente agradeceu a compra.", confidence: "media" }));
}

{
  const { browser, page, errors } = await launch();
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  await login(page, "/tracking?aba=sugestoes");
  await page.getByTestId("wa-suggestions").waitFor();
  check((await page.getByTestId("tracking-panel-tab-sugestoes").innerText()).includes("(2)") && page.url().includes("aba=conversas"), "?aba=sugestoes leva a Conversas, e o bloco mostra quantas sugestões esperam");
  check(await page.getByTestId("wa-suggestion").count() === 2, "lista as 2 sugestões pendentes");
  const txt = await page.getByTestId("wa-suggestions").innerText();
  check(txt.includes("João") && txt.includes("final 8888") && txt.includes("Loja Atacado") && txt.includes("comprovante do PIX") && txt.includes("Confiança alta"),
    "cada sugestão mostra nome, final do número, cliente, motivo e confiança (sem texto da conversa)");

  // IA: chave inválida é recusada; válida liga; a chave nunca volta (fica em Tracking → Configurações)
  check(await page.getByTestId("wa-ai-card").count() === 0, "a chave da IA não fica na aba de vendas sugeridas");
  await page.getByTestId("tracking-section-config").click();
  await page.getByTestId("wa-ai-card").waitFor();
  const card = page.getByTestId("wa-ai-card");
  check(await card.getByRole("checkbox", { name: "Ligar a IA" }).isDisabled(), "sem chave, não liga a IA");
  await card.getByLabel(/Chave da Anthropic/).fill("chave-errada");
  await card.getByRole("button", { name: "Salvar chave" }).click();
  await card.getByText(/começa com "sk-ant-"/).waitFor();
  const KEY = "sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  await card.getByLabel(/Chave da Anthropic/).fill(KEY);
  await card.getByRole("button", { name: "Salvar chave" }).click();
  await card.getByRole("checkbox", { name: "Ligar a IA" }).waitFor();
  await page.waitForFunction(() => !document.querySelector('[data-testid="wa-ai-card"] input[aria-label="Ligar a IA"][disabled]'));
  await card.getByRole("checkbox", { name: "Ligar a IA" }).click();
  await page.waitForFunction(() => document.querySelector('[data-testid="wa-ai-card"]')?.textContent?.includes("Ligada"));
  check(db.waAiSettings.has_key && db.waAiSettings.enabled, "chave salva e IA ligada");
  check(!(await page.content()).includes(KEY) && JSON.stringify(db.waAiSettings).includes(KEY) === false, "a chave nunca aparece na tela nem fica no registro da configuração");

  // Decidir (de volta ao Painel)
  await page.getByTestId("tracking-section-painel").click();
  // 25/11/2026: as sugestões ficam dentro de Conversas (bloco que abre e fecha)
  await page.getByTestId("conversas-sugestoes").waitFor();
  if (!(await page.getByTestId("wa-suggestions").isVisible())) await page.getByTestId("tracking-panel-tab-sugestoes").click();
  await page.getByTestId("wa-suggestions").waitFor();
  // 22/11/2026: o botão "Houve venda" saiu (só anotava a decisão e a venda não ia ao Pixel). Agora é "Marcar a venda" (abre a conversa) ou "Descartar".
  check(await page.getByRole("button", { name: "Houve venda" }).count() === 0, "não existe mais o botão 'Houve venda' (era enganoso)");
  const marcar = page.getByTestId("wa-suggestion").filter({ hasText: "João" }).getByTestId("wa-suggestion-mark");
  check((await marcar.getAttribute("href")).includes("marcar=1") && (await marcar.innerText()).includes("Marcar a venda"), "o botão 'Marcar a venda' leva à conversa com a marcação aberta");
  await page.getByTestId("wa-suggestion").filter({ hasText: "João" }).getByRole("button", { name: "Descartar" }).click();
  await page.getByText("Descartadas (1)").waitFor();
  const s1 = db.waSuggestions.find((x) => x.id === "s1");
  check(s1 && s1.status === "descartada" && s1.expires_at, "'Descartar' guarda a decisão com prazo de 30 dias");
  check(await page.getByTestId("wa-suggestion").count() === 2, "a descartada passa para a lista de descartadas");
  await page.getByTestId("wa-suggestion").filter({ hasText: "Ana" }).getByRole("button", { name: "Descartar" }).click();
  await page.getByText("Descartadas (2)").waitFor();
  check(db.waSuggestions.every((x) => x.status !== "pendente"), "descartar também guarda a decisão");
  await page.getByTestId("wa-suggestions-empty").waitFor();
  await page.getByTestId("wa-suggestion").filter({ hasText: "Ana" }).getByRole("button", { name: "Voltar para pendente" }).click();
  await page.getByText("Para conferir (1)").waitFor();
  check(db.waSuggestions.find((x) => x.push_name === "Ana").expires_at === null, "voltar para pendente tira o prazo");

  // 01/12/2026: com o cliente escolhido, a faixa diz a situação da IA e do WhatsApp (ex.: WhatsApp desconectado).
  db.whatsappConnections.push({ id: "w-sit", container_id: "t-cont", client_id: CLI, phone_number_id: "", waba_id: null, has_app_secret: false, enabled: true,
    last_webhook_at: "2026-11-24T15:11:01Z", last_error_at: null, last_error_message: null, mode: "nao_oficial", display_phone: null, verified_name: null,
    store_messages: true, store_ack_at: "2026-11-08T12:00:00Z", ai_suggest: true, gateway_state: "desconectado", excluded_at: null });
  await page.goto(page.url().replace(/\?.*$/, "") + `?aba=conversas&cliente=${CLI}`);
  await page.getByTestId("conversas-sugestoes-situacao").waitFor();
  // A faixa aparece antes de a conexão do cliente chegar ("Nenhum WhatsApp ligado"): espera o texto completo.
  await page.getByTestId("conversas-sugestoes-situacao").filter({ hasText: "WhatsApp desconectado" }).waitFor({ timeout: 10_000 }).catch(() => {});
  const situacao = await page.getByTestId("conversas-sugestoes-situacao").innerText();
  check(situacao.includes("IA ligada") && situacao.includes("WhatsApp desconectado (última mensagem recebida em 24/11)") && situacao.includes("1 para conferir"),
    `faixa mostra a situação: ${situacao}`);

  // 02/12/2026: análise da IA na hora para o cliente escolhido
  await page.getByTestId("wa-ai-agora").waitFor();
  check((await page.getByTestId("wa-ai-agora").innerText()).includes("últimos 3 dias que ainda não leu"), "botão de análise na hora aparece com o cliente escolhido");
  // 03/12/2026: período De/Até (padrão: últimos 3 dias) e contagem antes de gastar
  await page.getByText("5 conversa(s) ainda não lida(s) pela IA.").waitFor();
  check((await page.getByTestId("wa-ai-agora-botao").innerText()).includes("Analisar 5 conversa(s) agora"), "o botão diz quantas conversas vai ler");
  const deMin = await page.getByTestId("wa-ai-de").getAttribute("min");
  await page.getByTestId("wa-ai-de").fill(new Date(new Date(deMin + "T12:00:00Z").getTime() - 86400000).toISOString().slice(0, 10));
  await page.getByText("no máximo 31 dias para trás").waitFor();
  check(await page.getByTestId("wa-ai-agora-botao").isDisabled(), "mais de 31 dias para trás: o botão fica travado");
  await page.getByTestId("wa-ai-de").fill(deMin);
  await page.getByText("5 conversa(s) ainda não lida(s) pela IA.").waitFor();
  await page.getByTestId("wa-ai-agora-botao").click();
  await page.waitForFunction(() => document.querySelector('[data-testid="wa-ai-agora"]')?.textContent?.includes("5 conversa(s) lida(s)"));
  check((await page.getByTestId("wa-ai-agora").innerText()).includes("1 possível(is) venda(s)"), "mostra o resultado da análise");
  check(db.waAiLastRunArgs?.p_from === deMin && db.waAiLastRunArgs?.p_reavaliar === false, "o pedido leva o período escolhido e só as não lidas");
  await page.getByText("Nada novo nesse período: a IA já leu todas as conversas.").waitFor();
  check(await page.getByTestId("wa-ai-agora-botao").isDisabled(), "depois de ler, nada novo: não gasta de novo");
  await page.getByTestId("wa-ai-reavaliar").click();
  await page.getByText("5 conversa(s) no período.").waitFor();
  check(!(await page.getByTestId("wa-ai-agora-botao").isDisabled()), "com \"Reavaliar também as já lidas\", dá para ler de novo");
  await page.getByTestId("wa-ai-agora").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "../../docs/etapa-34-tracking/T5.44-periodo-e-contagem.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId("wa-ai-agora").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "../../docs/etapa-34-tracking/T5.44-periodo-e-contagem-celular.png" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByTestId("wa-ai-agora-botao").click();
  await page.getByText("A IA já analisou este cliente há pouco", { exact: false }).first().waitFor();
  check(db.waAiRuns.length === 1, "no máximo 1 análise a cada 10 minutos por cliente");
  check(errors.length === 0, `sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}
{
  const { browser, page } = await launch();
  const db = await mockSupabase(page, { role: "gestor" });
  seed(db);
  await login(page, "/tracking?aba=sugestoes");
  await page.getByTestId("wa-suggestions").waitFor();
  check(await page.getByTestId("wa-suggestion").count() === 2 && await page.getByTestId("wa-ai-card").count() === 0, "gestor vê as sugestões, mas não configura a IA");
  await browser.close();
}
{
  const { browser, page } = await launch();
  const db = await mockSupabase(page, { role: "visualizador" });
  seed(db);
  await login(page, "/tracking?aba=sugestoes");
  await page.getByTestId("wa-suggestions").waitFor();
  check(await page.getByTestId("wa-suggestion").count() === 0 && await page.getByTestId("wa-ai-card").count() === 0, "visualizador não vê sugestões nem a IA");
  await browser.close();
}
{
  // Account Manager com papel Equipe: vê e decide pela página própria, sem abrir o Tracking
  const { browser, page } = await launch();
  const db = await mockSupabase(page, { role: "equipe" });
  seed(db);
  await login(page, "/vendas-sugeridas");
  await page.getByTestId("wa-suggestions").waitFor();
  await page.getByTestId("wa-suggestion").nth(1).waitFor({ timeout: 10_000 }).catch(() => {}); // espera a lista carregar antes de contar
  check(await page.getByTestId("wa-suggestion").count() === 2 && await page.getByTestId("wa-ai-card").count() === 0, "equipe (Account Manager) vê as sugestões, sem o cartão da IA");
  check(await page.getByRole("link", { name: "Vendas sugeridas" }).count() >= 1, "o menu mostra Vendas sugeridas para a equipe");
  await page.getByTestId("wa-suggestion").filter({ hasText: "João" }).getByRole("button", { name: "Descartar" }).click();
  await page.getByText("Descartadas (1)").waitFor();
  check(db.waSuggestions.filter((x) => x.status === "descartada").length === 1, "equipe consegue decidir");
  check(await page.getByTestId("wa-ai-agora").count() === 0, "sem ser AM de cliente com a IA ligada, a equipe não vê o botão de análise");
  await page.goto(`${page.url().split("/vendas-sugeridas")[0]}/tracking`);
  await page.waitForTimeout(800);
  check(!page.url().includes("/tracking") || await page.getByTestId("container-card").count() === 0, "equipe continua sem abrir o Tracking");
  await browser.close();
}
{
  // 02/12/2026: Account Manager (papel Equipe) pede a análise na hora pela página Vendas sugeridas
  const { browser, page, errors } = await launch();
  const db = await mockSupabase(page, { role: "equipe" });
  seed(db);
  db.waAiAmClients = [CLI];
  db.whatsappConnections.push({ id: "w-am", container_id: "t-cont", client_id: CLI, phone_number_id: "", waba_id: null, has_app_secret: false, enabled: true,
    last_webhook_at: null, last_error_at: null, last_error_message: null, mode: "nao_oficial", display_phone: null, verified_name: null,
    store_messages: true, store_ack_at: "2026-11-08T12:00:00Z", ai_suggest: true, gateway_state: "conectado", excluded_at: null });
  await login(page, "/vendas-sugeridas");
  await page.getByTestId("wa-ai-agora").waitFor();
  await page.getByTestId("wa-ai-agora-botao").click();
  await page.waitForFunction(() => document.querySelector('[data-testid="wa-ai-agora"]')?.textContent?.includes("5 conversa(s) lida(s)"));
  check(db.waAiRuns.length === 1, "o Account Manager pede a análise do seu cliente e vê o resultado");
  check(errors.length === 0, `sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}
console.log("\nVendas sugeridas (T5.6): tudo certo.");
