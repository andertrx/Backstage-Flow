/**
 * Teste de navegador — Etapa 62.2: subtarefas no estilo ClickUp. Supabase SIMULADO.
 * Tabelinha com colunas editáveis na linha (nome, responsável, prazo, prioridade, status), sem apagar o resto da subtarefa,
 * linha "+ Adicionar subtarefa" contínua (Enter, Esc), colar várias linhas cria várias, esconder concluídas, só leitura quando arquivada, celular.
 */
import { check, launch, login, mockSupabase, USER_ID } from "./support.mjs";

const SHOTS = "../../docs/etapa-62-tarefas-estilo-clickup";
const { browser, page, errors } = await launch();
await page.setViewportSize({ width: 1440, height: 1000 });
const db = await mockSupabase(page, { role: "admin" });
const sector = db.opsSectors.find((s) => s.name === "Design").id;
const now = new Date().toISOString();
const base = { client_id: null, sector_id: sector, start_date: null, effort_hours: null, visibility: "setor", client_stage_id: null, mandatory: false,
  created_by: USER_ID, created_at: now, updated_at: now, completed_at: null, archived_at: null, version: 1 };
const parent = { ...base, id: crypto.randomUUID(), number: ++db.opsTaskSeq, title: "Lançamento da coleção", description: null, priority: "alta", due_date: null,
  tags: [], status_id: "em_andamento", people: [{ user_id: USER_ID, role: "principal" }] };
const sub = { ...base, id: crypto.randomUUID(), number: ++db.opsTaskSeq, title: "Briefing com o cliente", description: "Levar referências.", priority: "media",
  due_date: null, tags: ["urgente-cliente"], status_id: "nao_iniciado", people: [{ user_id: USER_ID, role: "principal" }], parent_id: parent.id, sub_position: 1 };
db.opsTasks.push(parent, sub);

await login(page, `/operacoes/tarefas?tarefa=${parent.id}`);
const d = page.getByTestId("ops-task-detail");
const linha = () => d.getByTestId("ops-subtask").filter({ hasText: "Briefing" });
await linha().waitFor();

// Colunas e edição na linha
const cab = await d.getByTestId("ops-subtasks").getByTestId("ops-subtask-cols").textContent();
check(["Nome", "Quem", "Prazo", "Prior.", "Status"].every((c) => cab.includes(c)), "cabeçalho das colunas (nome, quem, prazo, prioridade, status)");
const nomeLarg = (await linha().getByRole("button", { name: /Briefing com o cliente/ }).boundingBox()).width;
check(nomeLarg > 150, `o nome tem espaço na linha (${Math.round(nomeLarg)} px)`);
await linha().getByTestId("ops-subtask-priority").selectOption("urgente");
await page.waitForTimeout(300);
check(sub.priority === "urgente", "prioridade da subtarefa muda na linha");
check(sub.description === "Levar referências." && JSON.stringify(sub.tags) === '["urgente-cliente"]', "mudar um campo não apaga descrição nem etiquetas da subtarefa");
await linha().getByTestId("ops-subtask-due").fill("2030-03-10");
await page.waitForTimeout(300);
check(sub.due_date === "2030-03-10", "prazo da subtarefa muda na linha");
await linha().getByRole("button", { name: `Renomear subtarefa #${sub.number}` }).click();
await d.getByTestId("ops-subtask-rename").fill("Briefing aprovado");
await d.getByTestId("ops-subtask-rename").press("Enter");
await d.getByRole("button", { name: `#${sub.number} Briefing aprovado` }).waitFor();
check(sub.title === "Briefing aprovado", "renomear na linha (lápis + Enter)");
await linha().getByTestId("ops-subtask-status").selectOption({ label: "Em Andamento" });
await page.waitForTimeout(300);
check(sub.status_id === "em_andamento", "status da subtarefa muda na linha");
const hist = db.opsActivity.filter((a) => a.task_id === sub.id);
const editadas = hist.filter((a) => a.action === "tarefa.editada").map((a) => Object.keys(a.after ?? {}).join(","));
check(editadas.includes("prioridade") && editadas.includes("prazo") && editadas.includes("titulo") && hist.some((a) => a.action === "tarefa.status"),
  `cada mudança vai para o histórico da subtarefa, só com o campo mudado (${editadas.join(" | ")})`);

// Adicionar: Enter cria e o campo continua pronto; Esc limpa
const nova = d.getByLabel("Título da nova subtarefa");
await nova.fill("Arte do feed");
await nova.press("Enter");
await d.getByRole("button", { name: /Arte do feed/ }).waitFor();
check(await nova.evaluate((el) => el === document.activeElement) && (await nova.inputValue()) === "", "Enter cria e o campo fica pronto para a próxima");
await nova.fill("rascunho");
await nova.press("Escape");
check((await nova.inputValue()) === "" && await d.count() === 1, "Esc limpa o campo sem fechar a tarefa");

// Colar várias linhas
await nova.focus();
await page.evaluate(() => {
  const el = document.activeElement;
  const dt = new DataTransfer();
  dt.setData("text/plain", "- Legenda\n- Stories\n- Ok\n- Revisão final");
  el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
});
await d.getByRole("button", { name: /Revisão final/ }).waitFor();
const kids = db.opsTasks.filter((t) => t.parent_id === parent.id);
check(kids.length === 5 && kids.some((k) => k.title === "Legenda") && kids.some((k) => k.title === "Stories") && !kids.some((k) => k.title === "Ok"),
  "colar 4 linhas cria 3 subtarefas (a de menos de 3 letras fica de fora, sem o marcador \"-\")");
await d.getByText(/1 linha\(s\) com menos de 3 letras ficaram de fora/).waitFor();
check(kids.every((k) => k.people?.[0]?.user_id === USER_ID), "o responsável das novas vem o da tarefa principal");

// Concluir e esconder concluídas
await linha().getByRole("button", { name: `Concluir subtarefa #${sub.number}` }).click();
await d.getByTestId("ops-subtask-progress").getByText("1 de 5").waitFor();
await d.getByTestId("ops-subtask-hide-done").click();
await page.waitForTimeout(200);
check(await d.getByTestId("ops-subtask").count() === 4 && await linha().count() === 0, "esconder concluídas tira a concluída da lista");
await d.getByTestId("ops-subtasks").scrollIntoViewIfNeeded();
await page.screenshot({ path: `${SHOTS}/62.2-subtarefas.png` });
await d.getByTestId("ops-subtask-hide-done").click();
await page.waitForTimeout(200);
check(await d.getByTestId("ops-subtask").count() === 5, "mostrar concluídas volta a lista inteira");

// Celular
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(300);
await d.getByTestId("ops-subtasks").scrollIntoViewIfNeeded();
check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "celular: sem rolagem para o lado");
const campo = await nova.boundingBox();
check(campo.width > 180, `celular: o campo de nova subtarefa tem espaço (${Math.round(campo.width)} px)`);
await page.screenshot({ path: `${SHOTS}/62.2-celular.png` });

// Arquivada: só leitura
await page.setViewportSize({ width: 1440, height: 1000 });
await d.getByRole("button", { name: "Arquivar" }).click();
await d.getByRole("button", { name: "Desarquivar" }).waitFor();
check(await d.getByLabel("Título da nova subtarefa").count() === 0 && await d.getByTestId("ops-subtask-priority").count() === 0, "arquivada: subtarefas só leitura");
check(errors.length === 0, `sem erros no navegador (${errors.join(" | ")})`);
await browser.close();
console.log("\nSubtarefas estilo ClickUp (Etapa 62.2): tudo certo.");
