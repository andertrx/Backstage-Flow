/**
 * Teste de navegador (22/11/2026) — "Abrir a conversa e marcar a venda" (Vendas sugeridas) abre DE VERDADE a conversa da pessoa.
 * Antes o link só levava à lista de conversas do cliente. Aqui no celular (390 px), com uma sugestão JÁ DECIDIDA e dois contatos com o mesmo final de telefone.
 */
import { check, launch, login, mockSupabase } from "./support.mjs";

const CLI = "e0000000-0000-4000-8000-000000005801";
const client = (id, name) => ({ id, name, company: null, cnpj: null, owner_name: null, phone: null, email: null, notes: null, status: "ativo",
  timezone: "America/Sao_Paulo", is_demo: false, created_at: "2026-01-01T00:00:00Z", updated_at: "", created_by: null });
const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
const today = new Date().toISOString().slice(0, 10);
function seed(db) {
  db.clients.push(client(CLI, "Prata e Pérola"));
  db.trackingContainers.push({ id: "t-cont", client_id: CLI, name: "pratapherola.com.br", public_key: "bf_0123456789abcdef01234567", allowed_domains: ["pratapherola.com.br"],
    status: "ativo", test_mode: false, consent_mode: "nao_exigir", retention_days: 180, created_at: "2026-10-01T00:00:00Z", rules_version: null });
  db.waPeople.push(
    { id: 1, client_id: CLI, wa_hash: "a".repeat(64), phone: "5511999991925", push_name: "Gabriela Souza", last_at: ago(5), last_direction: "recebida",
      last_preview: "Oi, tem desconto?", messages: 1, origin: "desconhecida", from_ad: false, ad_id: null },
    { id: 2, client_id: CLI, wa_hash: "b".repeat(64), phone: "5521988881925", push_name: "Gabriela Miranda", last_at: ago(60), last_direction: "enviada",
      last_preview: "Entrega a caminho", messages: 3, origin: "anuncio_whatsapp", from_ad: true, ad_id: "120000000009" },
    { id: 3, client_id: CLI, wa_hash: "c".repeat(64), phone: "5531977778022", push_name: "Josefa", last_at: ago(120), last_direction: "recebida",
      last_preview: "Já mandei", messages: 1, origin: "desconhecida", from_ad: false, ad_id: null },
  );
  db.waMessages.push(
    { id: 1, person_id: 1, direction: "recebida", at: ago(5), body: "Oi, tem desconto?" },
    { id: 2, person_id: 2, direction: "recebida", at: ago(90), body: "A entrega chegou na portaria, obrigada!" },
    { id: 3, person_id: 2, direction: "enviada", at: ago(60), body: "Entrega a caminho" },
    { id: 4, person_id: 3, direction: "recebida", at: ago(120), body: "Já mandei o comprovante" },
  );
  const sug = (id, nome, tail) => ({ id, client_id: CLI, contact_id: null, push_name: nome, phone_tail: tail, day: today, reason: "Entrega confirmada.",
    confidence: "media", status: "descartada", decided_at: new Date().toISOString(), expires_at: new Date(Date.now() + 30 * 86400000).toISOString(), created_at: new Date().toISOString() });
  db.waSuggestions.push(sug("d1", "Gabriela Miranda", "1925"), sug("d2", "Josefa", "8022"));
  // pendente da Gabriela Souza (pessoa 1): "Marcar a venda" abre a conversa com a janela de marcar venda
  db.waSuggestions.push({ id: "p1", client_id: CLI, wa_hash: "a".repeat(64), contact_id: null, push_name: "Gabriela Souza", phone_tail: "1925", day: today, reason: "Cliente disse que vai pagar.",
    confidence: "alta", status: "pendente", decided_at: null, expires_at: null, created_at: new Date().toISOString() });
}

{
  const { browser, page, errors } = await launch();
  await page.setViewportSize({ width: 390, height: 844 });
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  await login(page, `/tracking?cliente=${CLI}&aba=sugestoes`);
  await page.getByTestId("wa-suggestions").waitFor();
  const link = page.getByTestId("wa-suggestion").filter({ hasText: "Gabriela Miranda" }).getByTestId("wa-suggestion-open");
  await link.waitFor();
  check((await link.getAttribute("href")).includes("final=1925") && (await link.getAttribute("href")).includes("nome=Gabriela+Miranda"), "o link leva quem é a pessoa (final do telefone e nome)");
  await link.click();
  await page.waitForURL("**aba=conversas**");
  // abre a conversa CERTA (a Gabriela Miranda, não a Gabriela Souza que tem o mesmo final), com o texto
  await page.getByText("A entrega chegou na portaria, obrigada!").waitFor();
  check(!(await page.getByText("Oi, tem desconto?").first().isVisible()), "não abriu a outra Gabriela (mesmo final de telefone)");
  check(await page.getByTestId("wa-chat-voltar").isVisible(), "no celular: conversa aberta em tela cheia, com Voltar");
  check((await page.getByTestId("wa-from-suggestion").innerText()).includes("Conversa da sugestão da IA aberta"), "avisa que é a conversa da sugestão");
  // Voltar e ver todas
  await page.getByTestId("wa-chat-voltar").click();
  await page.getByRole("button", { name: "Ver todas as conversas" }).click();
  await page.getByTestId("wa-conversation").nth(2).waitFor();
  check(await page.getByTestId("wa-conversation").count() === 3, "'Ver todas as conversas' limpa o filtro");
  check(errors.length === 0, `sem erros no console (${errors.join(" | ")})`);
  await browser.close();
}
{
  // "Marcar a venda" numa sugestão pendente: abre a conversa JÁ com a janela de marcar venda; marcar confirma a sugestão e manda a Compra ao Meta
  const { browser, page, errors } = await launch();
  await page.setViewportSize({ width: 390, height: 844 });
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  await login(page, `/tracking?cliente=${CLI}&aba=sugestoes`);
  await page.getByTestId("wa-suggestions").waitFor();
  check(await page.getByRole("button", { name: "Houve venda" }).count() === 0, "sem o botão enganoso 'Houve venda'");
  await page.getByTestId("wa-suggestion").filter({ hasText: "Gabriela Souza" }).getByTestId("wa-suggestion-mark").click();
  const sale = page.getByTestId("mark-sale");
  await sale.waitFor();
  check(true, "a janela 'Marcar venda' abre sozinha na conversa certa");
  await sale.getByLabel("Valor da venda").fill("150");
  await sale.getByRole("button", { name: "Marcar venda" }).click();
  await page.waitForFunction(() => document.body.textContent.includes("Venda registrada"));
  check(db.waSuggestions.find((x) => x.id === "p1").status === "confirmada", "marcar a venda confirma a sugestão");
  check(db.contactQueue.some((q) => q.event_name === "Purchase" && q.value === 150), "e a Compra entra na fila de envio ao Meta");
  // 03/12/2026: marcou a venda → a pessoa SAI da lista de sugestões (nem em "Para conferir", nem em "Descartadas")
  await page.goto(`${page.url().split("/tracking")[0]}/tracking?cliente=${CLI}&aba=sugestoes`);
  await page.getByTestId("wa-suggestions").waitFor();
  check(await page.getByTestId("wa-suggestion").filter({ hasText: "Gabriela Souza" }).count() === 0, "marcou a venda: a pessoa some da lista de sugestões");
  check(errors.length === 0, `sem erros no console (${errors.join(" | ")})`);
  await browser.close();
}
{
  // Sugestão CONFIRMADA não aparece mais na lista (03/12/2026). E, com venda já marcada, a marcação NÃO abre sozinha (evita compra dobrada)
  const { browser, page } = await launch();
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  db.waSuggestions.push({ id: "c1", client_id: CLI, contact_id: null, push_name: "Mileide", phone_tail: "7864", day: today, reason: "Venda já marcada.",
    confidence: "alta", status: "confirmada", decided_at: new Date().toISOString(), expires_at: new Date(Date.now() + 30 * 86400000).toISOString(), created_at: new Date().toISOString() });
  db.waPeople.find((x) => x.id === 2).conversation_sales = 1;
  db.contacts.push({ id: 900, client_id: CLI, wa_hash: "b".repeat(64), ph_hash: "b".repeat(64), sales: 1, archived_at: null, stage_id: null, profile_id: null });
  await login(page, `/tracking?cliente=${CLI}&aba=sugestoes`);
  await page.getByTestId("wa-suggestions").waitFor();
  check(await page.getByTestId("wa-suggestion").filter({ hasText: "Mileide" }).count() === 0, "sugestão confirmada (venda marcada) não aparece na lista");
  await page.goto(`${page.url().split("/tracking")[0]}/tracking?cliente=${CLI}&aba=conversas&marcar=1&final=1925&nome=Gabriela+Miranda`);
  await page.getByText("A entrega chegou na portaria, obrigada!").waitFor();
  check(await page.getByTestId("mark-sale").count() === 0, "pessoa que já tem venda: a marcação NÃO abre sozinha (não duplica a compra)");
  check((await page.getByText("já tinha venda marcada").count()) === 1, "avisa que já tinha venda marcada");
  await browser.close();
}
{
  // 22/11/2026 — sem valor: em vez de bloquear, marca só "Qualificado" e envia apenas o LeadQualificado (sem Compra, sem venda)
  const { browser, page, errors } = await launch();
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  await login(page, `/clientes/${CLI}/conversas?final=1925&nome=Gabriela+Souza&marcar=1`);
  await page.waitForURL("**aba=conversas**");
  const sale = page.getByTestId("mark-sale");
  await sale.waitFor();
  const botao = sale.getByTestId("mark-sale-submit");
  check((await botao.innerText()).includes("Só qualificar") && await botao.isEnabled(), "sem valor: o botão deixa de bloquear e vira 'Só qualificar (sem venda)'");
  await sale.getByLabel("Valor da venda").fill("150");
  check((await botao.innerText()).includes("Marcar venda"), "com valor: volta a ser 'Marcar venda'");
  await sale.getByLabel("Valor da venda").fill("");
  await botao.click();
  await page.waitForFunction(() => document.body.textContent.includes("Marcado como Qualificado"));
  const k = db.contacts.find((c) => c.client_id === CLI && c.wa_hash === "a".repeat(64));
  check(k && k.sales === 0, "não registrou venda (0 vendas)");
  check(db.contactQueue.some((q) => q.contact_id === k.id && q.event_name === "LeadQualificado"), "o LeadQualificado entrou na fila de envio ao Meta");
  check(!db.contactQueue.some((q) => q.event_name === "Purchase"), "nenhuma Compra foi enviada");
  check(db.waSuggestions.find((x) => x.id === "p1").status === "pendente", "a sugestão da IA continua pendente (venda ainda não marcada)");
  check(db.contactHistory.some((h) => h.contact_id === k.id && h.kind === "etapa" && h.meta_event === "LeadQualificado"), "o histórico do contato mostra o LeadQualificado enviado");
  // A tela passa a mostrar a situação real da pessoa (era sempre "Marcar venda", sem dizer que já estava qualificada)
  await page.getByTestId("wa-chat-qualificado").waitFor();
  check((await page.getByTestId("wa-chat-qualificado").innerText()).includes("Qualificado"), "selo no topo da conversa: Qualificado — enviado ao Meta (sem venda)");
  check((await page.getByTestId("wa-mark-sale").innerText()).trim() === "Marcar venda", "já qualificada e sem venda: o botão diz 'Marcar venda'");
  await page.getByTestId("wa-mark-sale").click();
  await page.getByTestId("mark-sale-ja-qualificada").waitFor();
  const btn2 = page.getByTestId("mark-sale").getByTestId("mark-sale-submit");
  check(await btn2.count() === 0, "já qualificada: 'só qualificar' não é mais oferecido (não faria nada)");
  check(await page.getByTestId("mark-sale").getByTestId("mark-sale-sem-valor").isEnabled(), "já qualificada: dá para marcar a venda sem valor");
  await page.getByTestId("mark-sale").getByLabel("Valor da venda").fill("150");
  await page.getByTestId("mark-sale").getByRole("button", { name: "Marcar venda" }).click();
  await page.waitForFunction(() => document.body.textContent.includes("Venda registrada"));
  await page.getByText("1 venda(s) marcada(s)").first().waitFor();
  check((await page.getByTestId("wa-mark-sale").innerText()).trim() === "Marcar outra venda", "com venda marcada: o botão vira 'Marcar outra venda'");
  check(db.contactQueue.filter((q) => q.event_name === "LeadQualificado").length === 1 && db.contactQueue.some((q) => q.event_name === "Purchase" && q.value === 150), "a Compra saiu e o LeadQualificado NÃO foi enviado de novo");
  check(errors.length === 0, `sem erros no console (${errors.join(" | ")})`);
  await browser.close();
}
{
  // 03/12/2026 — no COMPUTADOR, "Só abrir a conversa" com a lista de sugestões na tela: a conversa abre e a tela rola até ela (antes ficava 1.400 px abaixo, fora da vista)
  const { browser, page, errors } = await launch();
  await page.setViewportSize({ width: 1576, height: 600 });
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  await login(page, `/tracking?cliente=${CLI}&aba=conversas`);
  await page.getByTestId("wa-suggestions").waitFor();
  await page.getByTestId("wa-suggestion").filter({ hasText: "Gabriela Miranda" }).getByTestId("wa-suggestion-open").click();
  const texto = page.getByText("A entrega chegou na portaria, obrigada!").first();
  await texto.waitFor();
  await page.waitForFunction(() => window.scrollY > 200);
  await page.waitForTimeout(900);
  const box = await texto.boundingBox();
  check(box !== null && box.y >= 0 && box.y < 600, `computador: a conversa aparece na tela depois de clicar (y=${box && Math.round(box.y)})`);
  check(errors.length === 0, `sem erros no console (${errors.join(" | ")})`);
  await browser.close();
}
{
  // 03/12/2026 — venda SEM valor: registra a venda mesmo assim (Contato com valor "—", Meta recebe a compra com valor 0)
  const { browser, page, errors } = await launch();
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  await login(page, `/clientes/${CLI}/conversas?final=1925&nome=Gabriela+Souza&marcar=1`);
  await page.waitForURL("**aba=conversas**");
  const sale = page.getByTestId("mark-sale");
  await sale.waitFor();
  await sale.getByTestId("mark-sale-sem-valor-aviso").waitFor();
  await page.screenshot({ path: "../../docs/etapa-34-tracking/T5.45-venda-sem-valor.png" });
  check((await sale.getByTestId("mark-sale-sem-valor").innerText()).includes("Marcar venda sem valor") && await sale.getByTestId("mark-sale-sem-valor").isEnabled(), "sem valor: aparece 'Marcar venda sem valor'");
  check(await sale.getByTestId("mark-sale-submit").isEnabled(), "e 'Só qualificar (sem venda)' continua disponível");
  await sale.getByLabel("Valor da venda").fill("150");
  check(await sale.getByTestId("mark-sale-sem-valor").count() === 0, "com valor: só 'Marcar venda'");
  await sale.getByLabel("Valor da venda").fill("");
  await sale.getByTestId("mark-sale-sem-valor").click();
  await page.waitForFunction(() => document.body.textContent.includes("Venda registrada, sem valor"));
  const k = db.contacts.find((c) => c.client_id === CLI && c.wa_hash === "a".repeat(64));
  check(k && k.sales === 1, "a venda foi registrada (1 venda)");
  check(db.contactQueue.some((q) => q.event_name === "Purchase" && q.value === 0 && q.currency === "BRL"), "o Meta recebeu a compra com valor 0");
  check(db.contactQueue.some((q) => q.event_name === "LeadQualificado"), "e o lead qualificado");
  const h = db.contactHistory.find((x) => x.contact_id === k.id && x.kind === "venda");
  check(h && h.value_micros === null && String(h.meta_note).includes("Valor não informado"), "o histórico guarda valor 'não informado' (—), sem inventar receita");
  check(db.waSuggestions.find((x) => x.id === "p1").status === "confirmada", "a sugestão da IA vira confirmada");
  check(errors.length === 0, `sem erros no console (${errors.join(" | ")})`);
  await browser.close();
}
{
  // Pessoa que não está mais na lista: avisa, sem quebrar
  const { browser, page } = await launch();
  const db = await mockSupabase(page, { role: "admin" });
  seed(db);
  await login(page, `/clientes/${CLI}/conversas?final=0000&nome=Ninguem`);
  await page.waitForURL("**aba=conversas**");
  await page.getByTestId("wa-from-suggestion").waitFor();
  await page.getByText("Não achamos essa conversa na lista").waitFor();
  check(true, "conversa que não existe mais: a tela avisa e oferece 'Ver todas'");
  await browser.close();
}
console.log("OK: sugestao-abrir-conversa");
