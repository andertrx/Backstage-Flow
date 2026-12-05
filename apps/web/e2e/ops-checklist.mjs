/**
 * Teste de navegador — Etapa 62.4: checklist dentro da tarefa (estilo ClickUp). Supabase SIMULADO.
 * Incluir com Enter (campo continua pronto), colar várias linhas, marcar (progresso %), renomear, tirar (fica guardado e no histórico),
 * não bloqueia finalizar a tarefa, arquivada fica só leitura, celular.
 */
import { check, launch, login, mockSupabase, USER_ID } from "./support.mjs";

const SHOTS = "../../docs/etapa-62-tarefas-estilo-clickup";
const { browser, page, errors } = await launch();
await page.setViewportSize({ width: 1440, height: 1000 });
const db = await mockSupabase(page, { role: "admin" });
const sector = db.opsSectors.find((s) => s.name === "Design").id;
const now = new Date().toISOString();
const task = { id: crypto.randomUUID(), number: ++db.opsTaskSeq, title: "Post de lançamento", description: null, client_id: null, sector_id: sector, priority: "media",
  start_date: null, due_date: null, effort_hours: null, visibility: "setor", tags: [], status_id: "em_andamento", people: [{ user_id: USER_ID, role: "principal" }],
  client_stage_id: null, mandatory: false, version: 1, created_by: USER_ID, created_at: now, updated_at: now, completed_at: null, archived_at: null };
db.opsTasks.push(task);

await login(page, `/operacoes/tarefas?tarefa=${task.id}`);
const d = page.getByTestId("ops-task-detail");
const cl = d.getByTestId("ops-checklist");
await cl.waitFor();
const novo = cl.getByLabel("Novo item da checklist");

// Incluir com Enter
await novo.fill("Escrever a legenda");
await novo.press("Enter");
await cl.getByTestId("ops-checklist-item").first().waitFor();
check(await novo.evaluate((el) => el === document.activeElement) && (await novo.inputValue()) === "", "Enter inclui e o campo fica pronto para o próximo");

// Colar várias linhas (com marcadores)
await novo.focus();
await page.evaluate(() => {
  const dt = new DataTransfer();
  dt.setData("text/plain", "[ ] Escolher a foto\n- Revisar ortografia\n1. Agendar no Instagram");
  document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
});
await cl.getByTestId("ops-checklist-item").nth(3).waitFor();
const textos = await cl.getByTestId("ops-checklist-item").allTextContents();
check(textos.length === 4 && textos[1].includes("Escolher a foto") && textos[3].includes("Agendar no Instagram") && !textos.join("").includes("[ ]"),
  "colar 3 linhas inclui 3 itens, sem os marcadores, na ordem");

// Marcar e progresso
await cl.getByRole("checkbox", { name: "Marcar Escrever a legenda" }).click();
await cl.getByTestId("ops-checklist-progress").getByText("25%").waitFor();
await cl.getByRole("checkbox", { name: "Marcar Escolher a foto" }).click();
await cl.getByTestId("ops-checklist-progress").getByText("50%").waitFor();
check(db.opsChecklist.filter((c) => c.feito).length === 2 && (await cl.locator("h3").textContent()).includes("2/4"), "marcar grava e o progresso mostra 2/4 e 50%");
await cl.getByRole("checkbox", { name: "Desmarcar Escolher a foto" }).click();
await cl.getByTestId("ops-checklist-progress").getByText("25%").waitFor();
check(db.opsChecklist.filter((c) => c.feito).length === 1, "desmarcar volta");

// Renomear
await cl.getByRole("button", { name: "Revisar ortografia", exact: true }).click();
await cl.getByTestId("ops-checklist-rename").fill("Revisar ortografia e hashtags");
await cl.getByTestId("ops-checklist-rename").press("Enter");
await cl.getByText("Revisar ortografia e hashtags").waitFor();
check(db.opsChecklist.some((c) => c.texto === "Revisar ortografia e hashtags"), "clique no texto renomeia (Enter salva)");

// Tirar: fica guardado
await cl.getByRole("button", { name: "Tirar Agendar no Instagram da checklist" }).click();
await page.waitForFunction(() => document.querySelectorAll('[data-testid="ops-checklist-item"]').length === 3);
check(db.opsChecklist.length === 4 && db.opsChecklist.find((c) => c.texto === "Agendar no Instagram").arquivado_em != null, "tirar arquiva o item (continua guardado)");
const hist = await d.getByTestId("ops-task-history").innerText();
check(["Incluiu na checklist", "Marcou na checklist", "Desmarcou na checklist", "Renomeou item da checklist", "Tirou da checklist"].every((x) => hist.includes(x)),
  "o histórico mostra incluir, marcar, desmarcar, renomear e tirar");
await cl.scrollIntoViewIfNeeded();
await page.screenshot({ path: `${SHOTS}/62.4-checklist.png` });

// Não bloqueia finalizar
await d.getByTestId("ops-task-status").selectOption({ label: "Finalizado" });
await page.waitForTimeout(400);
check(task.status_id !== "em_andamento", "checklist incompleta não impede finalizar a tarefa (como no ClickUp)");

// Celular
await page.setViewportSize({ width: 390, height: 844 });
await cl.scrollIntoViewIfNeeded();
check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "celular: sem rolagem para o lado");
await page.screenshot({ path: `${SHOTS}/62.4-celular.png` });

// Arquivada: só leitura
await page.setViewportSize({ width: 1440, height: 1000 });
await d.getByRole("button", { name: "Arquivar" }).click();
await d.getByRole("button", { name: "Desarquivar" }).waitFor();
check(await cl.getByLabel("Novo item da checklist").count() === 0 && await cl.getByRole("checkbox").first().isDisabled(), "arquivada: checklist só leitura");
check(errors.length === 0, `sem erros no navegador (${errors.join(" | ")})`);
await browser.close();
console.log("\nChecklist (Etapa 62.4): tudo certo.");
