/**
 * Teste de navegador — Etapa 62.3: subtarefas nas listas, estilo ClickUp. Supabase SIMULADO.
 * Lista: setinha abre as subtarefas logo abaixo, concluir pela bolinha. Kanban: "N/M subtarefas" abre a minilista no cartão,
 * concluir ali sem abrir a tarefa, clicar no nome abre a subtarefa. Tarefa sem subtarefas não tem setinha nem rodapé.
 */
import { check, launch, login, mockSupabase, USER_ID } from "./support.mjs";

const SHOTS = "../../docs/etapa-62-tarefas-estilo-clickup";
const { browser, page, errors } = await launch();
await page.setViewportSize({ width: 1440, height: 950 });
const db = await mockSupabase(page, { role: "admin" });
const sector = db.opsSectors.find((s) => s.name === "Design").id;
const now = new Date().toISOString();
const base = { client_id: null, sector_id: sector, start_date: null, due_date: null, effort_hours: null, visibility: "setor", client_stage_id: null, mandatory: false,
  description: null, tags: [], priority: "media", created_by: USER_ID, created_at: now, updated_at: now, completed_at: null, archived_at: null, version: 1,
  people: [{ user_id: USER_ID, role: "principal" }] };
const parent = { ...base, id: crypto.randomUUID(), number: ++db.opsTaskSeq, title: "Lançamento da coleção", status_id: "em_andamento" };
const sozinha = { ...base, id: crypto.randomUUID(), number: ++db.opsTaskSeq, title: "Tarefa sem subtarefas", status_id: "nao_iniciado" };
const subs = ["Briefing", "Arte", "Legenda"].map((title, i) => ({ ...base, id: crypto.randomUUID(), number: ++db.opsTaskSeq, title, status_id: "nao_iniciado",
  parent_id: parent.id, sub_position: i + 1 }));
db.opsTasks.push(parent, sozinha, ...subs);

// ---- Lista
await login(page, "/operacoes/tarefas");
await page.getByRole("button", { name: "Lista" }).click();
const rowParent = page.getByTestId("ops-task-row").filter({ has: page.getByTestId("ops-subtask-expand") }).filter({ hasText: "Lançamento da coleção" });
await rowParent.waitFor();
check(await page.getByTestId("ops-task-row").filter({ hasText: "Tarefa sem subtarefas" }).getByTestId("ops-subtask-expand").count() === 0, "tarefa sem subtarefas não tem setinha");
await rowParent.getByTestId("ops-subtask-expand").click();
await page.getByTestId("ops-subtask-row").first().waitFor();
const nomes = await page.getByTestId("ops-subtask-row").evaluateAll((els) => els.map((e) => e.textContent));
check(nomes.length === 3 && nomes[0].includes("Briefing") && nomes[2].includes("Legenda"), "a setinha abre as 3 subtarefas logo abaixo, na ordem");
check(await page.getByTestId("ops-task-detail").count() === 0, "abrir a setinha não abre a tarefa");
await page.getByTestId("ops-subtask-row").first().getByRole("button", { name: `Concluir subtarefa #${subs[0].number}` }).click();
await page.getByTestId("ops-subtask-row").first().and(page.locator('[data-done="1"]')).waitFor();
check(db.opsTasks.find((t) => t.id === subs[0].id).status_id === "finalizado" || db.opsStatuses?.find?.((s) => s.id === db.opsTasks.find((t) => t.id === subs[0].id).status_id)?.category === "concluido",
  "concluir pela bolinha na Lista grava no banco");
await page.screenshot({ path: `${SHOTS}/62.3-lista.png` });
await rowParent.getByTestId("ops-subtask-expand").click();
await page.waitForTimeout(200);
check(await page.getByTestId("ops-subtask-row").count() === 0, "a setinha fecha as subtarefas");

// ---- Kanban
await page.getByRole("button", { name: "Kanban" }).click();
const cardParent = page.getByTestId("ops-task-card").filter({ has: page.getByTestId("ops-card-subtasks-toggle") });
await cardParent.waitFor();
check(await page.getByTestId("ops-task-card").filter({ hasText: "Tarefa sem subtarefas" }).getByTestId("ops-card-subtasks-toggle").count() === 0, "cartão sem subtarefas não tem rodapé");
// Espera a contagem atualizada (a subtarefa concluída na Lista pode levar um instante para chegar ao Kanban).
check(await cardParent.getByTestId("ops-card-subtasks-toggle").filter({ hasText: "1/3" }).waitFor({ timeout: 10_000 }).then(() => true, () => false), "rodapé do cartão mostra 1/3 subtarefas");
await cardParent.getByTestId("ops-card-subtasks-toggle").click();
await cardParent.getByTestId("ops-card-subtask").first().waitFor();
check(await cardParent.getByTestId("ops-card-subtask").count() === 3 && await page.getByTestId("ops-task-detail").count() === 0, "a minilista abre no cartão sem abrir a tarefa");
await cardParent.getByRole("button", { name: `Concluir subtarefa #${subs[1].number}` }).click();
await cardParent.getByTestId("ops-card-subtasks-toggle").getByText("2/3").waitFor();
check(true, "concluir no cartão atualiza o contador para 2/3");
await page.screenshot({ path: `${SHOTS}/62.3-kanban.png` });
await cardParent.getByRole("button", { name: `#${subs[2].number} Legenda` }).click();
await page.getByTestId("ops-task-detail").getByTestId("ops-task-title").getByText("Legenda").waitFor();
check(page.url().includes(`tarefa=${subs[2].id}`), "clicar no nome da subtarefa no cartão abre a subtarefa");
await page.getByRole("button", { name: "Fechar tarefa" }).click();

// celular
await page.setViewportSize({ width: 390, height: 844 });
await page.getByRole("button", { name: "Lista" }).click();
await page.getByTestId("ops-task-row").first().waitFor();
check(await page.evaluate(() => document.querySelector('[data-testid="ops-task-table"]')?.closest(".overflow-x-auto") != null), "celular: a tabela rola dentro do cartão");
check(errors.length === 0, `sem erros no navegador (${errors.join(" | ")})`);
await browser.close();
console.log("\nSubtarefas nas listas (Etapa 62.3): tudo certo.");
