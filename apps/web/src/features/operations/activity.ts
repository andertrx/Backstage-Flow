/** Nomes das ações do histórico da Central (tarefas, clientes e reuniões), em português. */
export const ACTION_LABELS: Record<string, string> = {
  "tarefa.criada": "Criou a tarefa",
  "tarefa.editada": "Editou",
  "tarefa.status": "Mudou o status",
  "tarefa.fila": "Moveu na fila do setor",
  "tarefa.pessoas": "Mudou as pessoas",
  "tarefa.arquivada": "Arquivou",
  "tarefa.desarquivada": "Desarquivou",
  "tarefa.dependencia_incluida": "Incluiu dependência",
  "tarefa.dependencia_retirada": "Retirou dependência",
  "tarefa.comentario": "Comentou",
  "tarefa.comentario_retirado": "Retirou um comentário",
  "tarefa.anexo_incluido": "Anexou arquivo",
  "tarefa.anexo_retirado": "Retirou anexo",
  "cliente.fluxo_iniciado": "Colocou o cliente no fluxo operacional",
  "cliente.etapa": "Mudou a etapa do cliente",
  "cliente.am": "Trocou o Account Manager",
  "cliente.reuniao_vinculada": "Vinculou a reunião de onboarding",
  "cliente.reuniao_desvinculada": "Desvinculou a reunião de onboarding",
  "cliente.reuniao_substituida": "Substituiu a reunião de onboarding",
  "cliente.dados": "Editou os dados do cliente",
  "cliente.observacoes": "Alterou as observações do onboarding",
  "tarefa.excluida": "Excluiu a tarefa",
  "tarefa.restaurada": "Restaurou a tarefa excluída",
  "cliente.atividade_retirada": "Retirou uma atividade registrada",
  "demanda.liberada": "Liberou uma demanda",
  "cliente.convertido": "Veio do Comercial (lead convertido)",
  "tarefa.da_reuniao": "Veio de uma reunião",
  "reuniao.criada": "Agendou a reunião",
  "reuniao.editada": "Alterou a reunião",
  "reuniao.realizada": "Registrou a reunião (ata e presença)",
  "reuniao.ata_editada": "Alterou a ata",
  "reuniao.cancelada": "Cancelou a reunião",
  "reuniao.item": "Registrou na reunião",
  "reuniao.item_retirado": "Retirou um item da reunião",
  "reuniao.tarefa_criada": "Transformou em tarefa",
  "tarefa.subtarefa_criada": "Criou uma subtarefa",
  "tarefa.subtarefa_incluida": "Incluiu uma subtarefa",
  "tarefa.subtarefa_removida": "Retirou uma subtarefa",
  "tarefa.checklist_incluido": "Incluiu na checklist",
  "tarefa.checklist_feito": "Marcou na checklist",
  "tarefa.checklist_reaberto": "Desmarcou na checklist",
  "tarefa.checklist_renomeado": "Renomeou item da checklist",
  "tarefa.checklist_retirado": "Tirou da checklist",
  "tarefa.repeticao": "Passou a repetir a tarefa",
  "tarefa.repeticao_parada": "Parou a repetição",
  "reuniao.repeticao": "Passou a repetir a reunião",
  "reuniao.repeticao_parada": "Parou a repetição",
};

const FREQUENCIES: Record<string, string> = { diaria: "todo dia", dias_uteis: "dias úteis", semanal: "toda semana", mensal: "todo mês" };
const repeatText = (a: Record<string, unknown>) =>
  `${FREQUENCIES[String(a.frequencia)] ?? ""}${a.inicio ? ` a partir de ${String(a.inicio).split("-").reverse().join("/")}` : ""}${a.fim ? ` até ${String(a.fim).split("-").reverse().join("/")}` : ""}`;

const MEETING_FIELDS: Record<string, string> = {
  titulo: "título", tipo: "tipo", inicio: "data e hora", duracao: "duração", setor: "setor", cliente: "cliente", local: "local",
  pauta: "pauta", organizador: "organizador", participantes: "participantes",
};
const ITEM_KINDS: Record<string, string> = { objetivo: "Objetivo", pendencia: "Pendência", decisao: "Decisão", bloqueio: "Bloqueio" };
const meetingRef = (a: Record<string, unknown>) => (a.reuniao ? `#${String(a.reuniao)} ${String(a.titulo_reuniao ?? "")}`.trim() : "");

const FIELD_LABELS: Record<string, string> = {
  titulo: "título", descricao: "descrição", cliente: "cliente", setor: "setor", status: "status", prioridade: "prioridade",
  inicio: "início", prazo: "prazo", esforco: "esforço", visibilidade: "quem vê", etiquetas: "etiquetas",
  etapa: "etapa do onboarding", obrigatoria: "obrigatória",
};

export interface ActivityNames {
  status: (id: string) => string;
  stage?: (id: string) => string;
  person?: (id: string) => string;
}

/** Detalhe curto de cada ação ("De → Para", nº da demanda, arquivo…). */
export function activityText(a: { action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null }, names: ActivityNames): string {
  const before = a.before ?? {};
  const after = a.after ?? {};
  const stage = names.stage ?? ((id: string) => id);
  const person = names.person ?? (() => "pessoa");
  switch (a.action) {
    case "tarefa.status": return `${names.status(String(before.status))} → ${names.status(String(after.status))}`;
    case "tarefa.fila": return `${before.coluna ? `${String(before.coluna)} → ` : ""}${String(after.coluna ?? "")}`;
    case "tarefa.editada": return `Mudou: ${Object.keys(after).map((k) => FIELD_LABELS[k] ?? k).join(", ")}`;
    case "tarefa.dependencia_incluida": return `Depende de #${String(after.depende_de)}`;
    case "tarefa.dependencia_retirada": return `Não depende mais de #${String(before.depende_de)}`;
    case "tarefa.subtarefa_criada": case "tarefa.subtarefa_incluida": return `#${String(after.numero ?? "")} ${String(after.titulo ?? "")}`.trim();
    case "tarefa.subtarefa_removida": return `#${String(after.numero ?? "")} ${String(after.titulo ?? "")}`.trim();
    case "tarefa.checklist_incluido": case "tarefa.checklist_feito": case "tarefa.checklist_reaberto": return String(after.item ?? "");
    case "tarefa.checklist_renomeado": return `${String(before.item ?? "")} → ${String(after.item ?? "")}`;
    case "tarefa.checklist_retirado": return String(before.item ?? "");
    case "tarefa.anexo_incluido": return String(after.arquivo ?? "");
    case "tarefa.anexo_retirado": return String(before.arquivo ?? "");
    case "cliente.fluxo_iniciado": return `Etapa: ${stage(String(after.etapa))}`;
    case "cliente.etapa": return `${stage(String(before.etapa))} → ${stage(String(after.etapa))}${after.regra ? ` (${String(after.regra)})` : ""}`;
    case "cliente.am": return `${before.am ? person(String(before.am)) : "ninguém"} → ${after.am ? person(String(after.am)) : "ninguém"}`;
    case "cliente.reuniao_vinculada": return `Reunião #${String(after.numero ?? "")} ${String(after.titulo ?? "")}`;
    case "cliente.reuniao_desvinculada": return "Sem reunião de onboarding";
    case "cliente.reuniao_substituida": return `Reunião #${String(before.numero ?? "")} → #${String(after.numero ?? "")}`;
    case "cliente.dados": return Array.isArray(after.campos) ? `Campos: ${(after.campos as unknown[]).map(String).join(", ")}` : "";
    case "cliente.observacoes": return after.texto ? String(after.texto).slice(0, 120) : "Observações apagadas";
    case "cliente.atividade_retirada": return String(before.titulo ?? "");
    case "cliente.convertido": return `Lead #${String(after.lead)} ${String(after.empresa ?? "")}${after.novo ? " · cliente criado" : " · vinculado"}`;
    case "tarefa.da_reuniao": return `Reunião ${meetingRef(after)}`;
    case "tarefa.criada": return after.repeticao ? `Repetição automática da tarefa #${String(after.repeticao)}` : "";
    case "tarefa.repeticao": case "reuniao.repeticao": return repeatText(after);
    case "reuniao.criada": return `${meetingRef(after)}${after.repeticao ? ` · repetição automática da reunião #${String(after.repeticao)}` : ""}`;
    case "reuniao.ata_editada": return meetingRef(after);
    case "reuniao.editada": return `${meetingRef(after)} · mudou: ${Object.keys(after).filter((k) => MEETING_FIELDS[k]).map((k) => MEETING_FIELDS[k]).join(", ")}`;
    case "reuniao.realizada": return `${meetingRef(after)}${Array.isArray(after.presentes) ? ` · presentes: ${(after.presentes as string[]).join(", ") || "ninguém marcado"}` : ""}`;
    case "reuniao.cancelada": return `${meetingRef(after)} · motivo: ${String(after.motivo ?? "")}`;
    case "reuniao.item": return `${ITEM_KINDS[String(after.tipo)] ?? ""}: ${String(after.texto ?? "")}`;
    case "reuniao.item_retirado": return `${ITEM_KINDS[String(before.tipo)] ?? ""}: ${String(before.texto ?? "")}`;
    case "reuniao.tarefa_criada": return `Tarefa #${String(after.tarefa)}: ${String(after.texto ?? "")}`;
    case "demanda.liberada": return `#${String(after.demanda)} ${String(after.titulo ?? "")} (${String(after.tarefas ?? 0)} tarefa(s))`;
    default: return "";
  }
}
