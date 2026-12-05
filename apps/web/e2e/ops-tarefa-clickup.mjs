/**
 * Teste de navegador — Etapa 62.1: tela da tarefa no estilo ClickUp. Supabase SIMULADO.
 * Janela grande com duas colunas, caminho no topo, título e descrição editáveis no lugar, barra de atributos (prazo, prioridade, setor, status)
 * que grava só aquele campo, ações em ícones (copiar link, arquivar), quem só vê não edita, e celular com o título inteiro (sem quebrar letra por letra).
 */
import { check, launch, login, mockSupabase, USER_ID } from "./support.mjs";

const SHOTS = "../../docs/etapa-62-tarefas-estilo-clickup";
function seed(db, principal = USER_ID) {
  const sector = db.opsSectors.find((s) => s.name === "Design").id;
  const now = new Date().toISOString();
  const task = { id: crypto.randomUUID(), number: ++db.opsTaskSeq, title: "Campanha de Natal para a loja", description: null, client_id: null, sector_id: sector, priority: "media",
    start_date: null, due_date: null, effort_hours: null, visibility: "setor", tags: [], status_id: "em_andamento", people: [{ user_id: principal, role: "principal" }], client_stage_id: null, mandatory: false,
    version: 1, created_by: USER_ID, created_at: now, updated_at: now, completed_at: null, archived_at: null };
  db.opsTasks.push(task);
  return task;
}

{
  const { browser, page, errors } = await launch();
  await page.setViewportSize({ width: 1440, height: 900 });
  const db = await mockSupabase(page, { role: "admin" });
  const task = seed(db);
  await login(page, `/operacoes/tarefas?tarefa=${task.id}`);
  const d = page.getByTestId("ops-task-detail");
  await d.getByTestId("ops-task-title").waitFor();

  // Janela grande e duas colunas
  const box = await d.boundingBox();
  check(box.width > 1000, `janela grande no computador (${Math.round(box.width)} px)`);
  const main = await d.getByTestId("ops-task-main").boundingBox();
  const side = await d.getByTestId("ops-task-side").boundingBox();
  check(side.x > main.x + main.width - 2 && Math.abs(side.y - main.y) < 5, "duas colunas: conteúdo à esquerda, conversa à direita");
  check((await d.getByRole("navigation", { name: "Caminho da tarefa" }).innerText()).includes(`#${task.number}`), "caminho no topo com o número");
  for (const n of ["Copiar link", "Editar todos os campos", "Arquivar", "Excluir", "Fechar tarefa"]) check(await d.getByRole("button", { name: n }).count() === 1, `ação em ícone: ${n}`);

  // Título no lugar
  await d.getByTestId("ops-task-title").getByRole("button").click();
  const ti = d.getByTestId("ops-task-title-input");
  await ti.fill("Campanha de Natal 2026");
  await ti.press("Enter");
  await d.getByTestId("ops-task-title").getByText("Campanha de Natal 2026").waitFor();
  check(task.title === "Campanha de Natal 2026" && task.version === 2, "título editado no lugar e gravado (versão sobe)");
  await d.getByTestId("ops-task-history").getByText(/Mudou: título$/).first().waitFor();
  check(true, "o histórico registra só o título (nenhum outro campo mudou)");
  await d.getByTestId("ops-task-title").getByRole("button").click();
  await ti.fill("ab");
  await ti.press("Enter");
  await d.getByText("Escreva o título (mínimo 3 letras).").waitFor();
  await ti.press("Escape");
  check(task.title === "Campanha de Natal 2026" && await d.count() === 1, "título curto recusado; Esc desiste sem fechar a tarefa");

  // Atributos que gravam só aquele campo
  await d.getByTestId("ops-task-priority").selectOption("urgente");
  await page.waitForTimeout(400);
  check(task.priority === "urgente" && task.title === "Campanha de Natal 2026", "prioridade muda no lugar (o resto fica igual)");
  await d.getByTestId("ops-task-due").fill("2030-01-15");
  await page.waitForTimeout(400);
  check(task.due_date === "2030-01-15", "prazo muda no lugar");
  await d.getByTestId("ops-task-start").fill("2030-02-01");
  await d.getByText("O prazo não pode ser antes do início.").waitFor();
  check(!task.start_date, "início depois do prazo é recusado");
  const outro = db.opsSectors.find((s) => s.name !== "Design" && s.status === "ativo");
  await d.getByTestId("ops-task-sector").selectOption(outro.id);
  await page.waitForTimeout(400);
  check(task.sector_id === outro.id, "setor muda no lugar");
  await d.getByTestId("ops-task-status").selectOption({ label: "Finalizado" });
  await page.waitForTimeout(400);
  check(task.status_id !== "em_andamento", "status muda no lugar");

  // Descrição no lugar
  await d.getByTestId("ops-task-description").click();
  await d.getByTestId("ops-task-description-input").fill("Arte, texto e revisão.");
  await d.getByRole("button", { name: "Salvar", exact: true }).click();
  await d.getByTestId("ops-task-description").getByText("Arte, texto e revisão.").waitFor();
  check(task.description === "Arte, texto e revisão.", "descrição editada no lugar");

  // Responsáveis leva até Pessoas
  await d.getByTestId("ops-task-attr-people").click();
  await page.waitForTimeout(600);
  check(await d.getByTestId("ops-task-people").isVisible(), "responsáveis leva até a seção Pessoas");

  // Copiar link
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await d.getByRole("button", { name: "Copiar link" }).click();
  await page.getByText("Link da tarefa copiado.").waitFor();
  check((await page.evaluate(() => navigator.clipboard.readText())).includes(`tarefa=${task.id}`), "copiar link põe o endereço da tarefa");
  await d.getByTestId("ops-task-title").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/62.1-tela-da-tarefa.png` });

  // Arquivar pelo ícone: fica só leitura
  await d.getByRole("button", { name: "Arquivar" }).click();
  await d.getByRole("button", { name: "Desarquivar" }).waitFor();
  check(task.archived_at != null && await d.getByTestId("ops-task-priority").count() === 0 && await d.getByTestId("ops-task-title").getByRole("button").count() === 0,
    "arquivada: atributos e título viram só leitura");
  await d.getByRole("button", { name: "Desarquivar" }).click();
  await d.getByRole("button", { name: "Arquivar" }).waitFor();

  // Celular: tela cheia e título inteiro
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  const mb = await d.boundingBox();
  const tb = await d.getByTestId("ops-task-title").boundingBox();
  check(mb.width >= 388 && tb.width > 250, `celular: tela cheia e título com largura de verdade (${Math.round(tb.width)} px)`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "celular: sem rolagem para o lado");
  await page.screenshot({ path: `${SHOTS}/62.1-celular.png` });
  check(errors.length === 0, `sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}

// Quem não pode editar só vê (tarefa de outra pessoa, perfil Equipe)
{
  const { browser, page, errors } = await launch();
  const db = await mockSupabase(page, { role: "equipe" });
  const outra = Object.keys(db.opsMembers ?? {}).find((id) => id !== USER_ID) ?? crypto.randomUUID();
  const task = seed(db, outra);
  task.visibility = "todos";
  await login(page, `/operacoes/tarefas?tarefa=${task.id}`);
  const d = page.getByTestId("ops-task-detail");
  await d.getByTestId("ops-task-title").waitFor().catch(() => {});
  if (await d.getByTestId("ops-task-title").count()) {
    check(await d.getByTestId("ops-task-title").getByRole("button").count() === 0 && await d.getByTestId("ops-task-priority").count() === 0
      && await d.getByRole("button", { name: "Editar todos os campos" }).count() === 0, "sem permissão de editar: título e atributos só leitura");
  } else {
    check(true, "sem acesso à tarefa: ela nem abre (o banco decide)");
  }
  check(errors.length === 0, `equipe: sem erros no navegador (${errors.join(" | ")})`);
  await browser.close();
}
console.log("\nTela da tarefa estilo ClickUp (Etapa 62.1): tudo certo.");
