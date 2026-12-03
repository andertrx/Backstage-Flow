import { ALERT_TYPE_LABELS } from "@backstage/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FriendlyError, friendlyDbError } from "@/lib/errors.ts";
import { supabase } from "@/lib/supabase.ts";

// Etapa 45.3 — configuração dos avisos no WhatsApp (grupo só do administrador).

export interface WaAvisosConfig {
  ativo: boolean;
  grupo_id: string | null;
  grupo_nome: string | null;
  tipos: string[];
  silencio_inicio: number;
  silencio_fim: number;
  repetir_horas: number;
  sem_gasto_inicio: number;
  sem_gasto_fim: number;
  sem_gasto_minutos: number;
}
/** T5.34 — período do aviso "sem gastar" por cliente (minutos). Cliente sem linha usa o geral. */
export interface WaSemGastoMinuto {
  cliente_id: string;
  minutos: number;
}
/** Períodos possíveis do aviso "sem gastar": de 6 a 12 horas (o pedido do Ander). */
export const WA_SEM_GASTO_PERIODOS = [360, 480, 600, 720];
export const waSemGastoPeriodoLabel = (m: number) => `${m / 60} h`;
export interface WaAviso {
  id: number;
  tipo: string;
  texto: string;
  status: "pendente" | "enviando" | "enviado" | "falhou" | "pulado";
  detalhe: string | null;
  created_at: string;
  enviado_em: string | null;
}

/** Tipos de aviso que o administrador pode ligar, na ordem da tela. */
export interface WaAvisoGrupo { id: string; titulo: string; nota?: string; tipos: { id: string; label: string; hint?: string }[] }
/** Opções de aviso, em grupos. Os tipos "n:..." são as notificações do sino da Central (as de quem salva aqui). */
export const WA_AVISO_GRUPOS: WaAvisoGrupo[] = [
  {
    id: "contas", titulo: "Alertas das contas de anúncio",
    nota: "Os mesmos alertas do Monitoramento: um aviso por alerta aberto, com lembrete se continuar aberto.",
    tipos: [
      { id: "sem_saldo", label: ALERT_TYPE_LABELS.sem_saldo },
      { id: "saldo_baixo", label: "Saldo acabando", hint: "no ritmo atual de gasto, conforme a regra de saldo do CRM" },
      { id: "pagamento_pendente", label: ALERT_TYPE_LABELS.pagamento_pendente },
      { id: "cobranca_problema", label: ALERT_TYPE_LABELS.cobranca_problema },
      { id: "sem_forma_pagamento", label: ALERT_TYPE_LABELS.sem_forma_pagamento },
      { id: "conta_restrita", label: ALERT_TYPE_LABELS.conta_restrita },
      { id: "conta_desativada", label: ALERT_TYPE_LABELS.conta_desativada },
      { id: "erro_api", label: "Erro de conexão com a plataforma" },
      { id: "sincronizacao_atrasada", label: ALERT_TYPE_LABELS.sincronizacao_atrasada },
      { id: "campanha_sem_entrega", label: ALERT_TYPE_LABELS.campanha_sem_entrega },
      { id: "queda_resultados", label: ALERT_TYPE_LABELS.queda_resultados },
      { id: "sem_gasto", label: "Cliente sem gastar", hint: "precisão de cerca de 1 hora; só em horário comercial" },
      { id: "campanha_critica", label: "Casos críticos de campanhas", hint: "só campanhas, só gravidade crítica (Monitoramento de Desempenho); vale só para os casos novos, a partir de quando você liga" },
    ],
  },
  {
    id: "tarefas", titulo: "Tarefas",
    nota: "As suas notificações de tarefas do sino da Central (as de quem salva esta tela).",
    tipos: [
      { id: "n:tarefa.atribuida", label: "Entrei numa tarefa" },
      { id: "n:tarefa.mencao", label: "Fui mencionado num comentário" },
      { id: "n:tarefa.comentario", label: "Comentário numa tarefa minha" },
      { id: "n:tarefa.concluida", label: "Tarefa que criei foi concluída" },
      { id: "n:tarefa.prazo", label: "Prazo amanhã" },
      { id: "n:tarefa.atrasada", label: "Tarefa atrasada" },
    ],
  },
  {
    id: "reunioes", titulo: "Reuniões",
    tipos: [
      { id: "n:reuniao.convite", label: "Fui chamado para uma reunião" },
      { id: "n:reuniao.hoje", label: "Reunião hoje" },
      { id: "n:reuniao.item", label: "Pendência para mim numa reunião" },
      { id: "n:cliente.reuniao", label: "Reunião de onboarding de um cliente" },
    ],
  },
  {
    id: "outros", titulo: "Clientes, leads e envios",
    tipos: [
      { id: "n:cliente.am", label: "Virei Account Manager de um cliente" },
      { id: "n:lead.responsavel", label: "Um lead ficou comigo" },
      { id: "n:whatsapp.sugestao", label: "A IA achou uma possível venda no WhatsApp de um cliente" },
      { id: "n:cliente.contato_vermelho", label: "Cliente há 5 dias ou mais sem contato no grupo" },
      { id: "envio_aprovar", label: "Última chamada para aprovar o envio semanal" },
    ],
  },
];
export const WA_AVISO_TIPOS = WA_AVISO_GRUPOS.flatMap((g) => g.tipos);

const KEY = ["wa-avisos"] as const;
const dbError = (e: { code?: string; message: string }, fb: string) => (e.code === "22023" || e.code === "42501" ? e.message : friendlyDbError(e, fb));

export function useWaAvisosConfig() {
  return useQuery({
    queryKey: [...KEY, "config"],
    queryFn: async () => {
      const { data, error } = await supabase.from("wa_avisos_config")
        .select("ativo,grupo_id,grupo_nome,tipos,silencio_inicio,silencio_fim,repetir_horas,sem_gasto_inicio,sem_gasto_fim,sem_gasto_minutos").eq("id", true).maybeSingle();
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os avisos no WhatsApp."));
      return data as WaAvisosConfig | null;
    },
  });
}

export function useWaSemGastoSilenciados() {
  return useQuery({
    queryKey: [...KEY, "silenciados"],
    queryFn: async () => {
      const { data, error } = await supabase.from("wa_sem_gasto_silenciados").select("cliente_id");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os clientes silenciados."));
      return new Set(((data as { cliente_id: string }[] | null) ?? []).map((r) => r.cliente_id));
    },
  });
}

/** T5.34 — o período escolhido por cliente (quem não tem escolha usa o geral). */
export function useWaSemGastoMinutos() {
  return useQuery({
    queryKey: [...KEY, "minutos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("wa_sem_gasto_minutos_clientes").select("cliente_id,minutos");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar o período de cada cliente."));
      return new Map(((data as WaSemGastoMinuto[] | null) ?? []).map((r) => [r.cliente_id, r.minutos]));
    },
  });
}

export function useWaAvisosRecentes() {
  return useQuery({
    queryKey: [...KEY, "recentes"],
    queryFn: async () => {
      const { data, error } = await supabase.from("wa_avisos").select("id,tipo,texto,status,detalhe,created_at,enviado_em").order("id", { ascending: false }).limit(8);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os últimos avisos."));
      return (data as WaAviso[] | null) ?? [];
    },
  });
}

export function useSalvarWaAvisos() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: {
      config: WaAvisosConfig;
      silenciar: { cliente_id: string; silenciar: boolean }[];
      minutos: { cliente_id: string; minutos: number | null }[];
    }) => {
      const c = v.config;
      const a = await supabase.rpc("wa_avisos_config_save", {
        p_ativo: c.ativo, p_grupo_id: c.grupo_id, p_grupo_nome: c.grupo_nome, p_tipos: c.tipos,
        p_ini: c.silencio_inicio, p_fim: c.silencio_fim, p_repetir: c.repetir_horas,
      });
      if (a.error) throw new FriendlyError(dbError(a.error, "Não conseguimos salvar os avisos."));
      const b = await supabase.rpc("wa_sem_gasto_config_save", { p_ini: c.sem_gasto_inicio, p_fim: c.sem_gasto_fim, p_minutos: c.sem_gasto_minutos });
      if (b.error) throw new FriendlyError(dbError(b.error, "Não conseguimos salvar a janela do aviso de sem gasto."));
      for (const s of v.silenciar) {
        const r = await supabase.rpc("wa_sem_gasto_silenciar", { p_cliente: s.cliente_id, p_silenciar: s.silenciar });
        if (r.error) throw new FriendlyError(dbError(r.error, "Não conseguimos salvar os clientes silenciados."));
      }
      for (const m of v.minutos) {
        const r = await supabase.rpc("wa_sem_gasto_minutos_save", { p_cliente: m.cliente_id, p_minutos: m.minutos });
        if (r.error) throw new FriendlyError(dbError(r.error, "Não conseguimos salvar o período do cliente."));
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

// ---------------------------------------------------------------------------
// Avisos no WhatsApp POR SETOR: um grupo para cada setor, com os avisos de cada um (só administrador).
// ---------------------------------------------------------------------------
export interface WaAvisoSetor {
  setor_id: string;
  ativo: boolean;
  grupo_id: string | null;
  grupo_nome: string | null;
  tipos: string[];
}

/** Avisos de tarefas do setor: valem para todo setor. */
const WA_SETOR_TAREFAS: WaAvisoGrupo = {
  id: "tarefas", titulo: "Tarefas do setor",
  nota: "Sobre as tarefas que são deste setor (não só as suas).",
  tipos: [
    { id: "st:tarefa.nova", label: "Tarefa nova no setor" },
    { id: "st:tarefa.prazo", label: "Prazo amanhã" },
    { id: "st:tarefa.atrasada", label: "Tarefa atrasada" },
    { id: "st:tarefa.concluida", label: "Tarefa concluída" },
  ],
};

/**
 * Avisos de cada setor. As opções específicas só existem no setor certo (o banco confere):
 * campanhas e contas só para a Gestão de Tráfego, onboarding só para o Account Manager, leads só para o Comercial.
 */
export function waAvisosDoSetor(nome: string): WaAvisoGrupo[] {
  const n = nome.trim().toLowerCase();
  const out: WaAvisoGrupo[] = [WA_SETOR_TAREFAS];
  if (n === "gestão de tráfego") {
    const contas = WA_AVISO_GRUPOS.find((g) => g.id === "contas");
    out.push({ id: "contas", titulo: "Contas de anúncio e campanhas", nota: contas?.nota, tipos: (contas?.tipos ?? []).filter((t) => t.id !== "sem_gasto") });
  }
  if (n === "account manager") {
    out.push({ id: "onboarding", titulo: "Onboarding dos clientes", tipos: [
      { id: "am:cliente.fluxo", label: "Cliente entrou no fluxo do onboarding" },
      { id: "am:cliente.etapa", label: "Cliente mudou de etapa" },
      { id: "am:cliente.reuniao", label: "Reunião de onboarding marcada" },
    ] });
  }
  if (n === "comercial") {
    out.push({ id: "leads", titulo: "Leads", nota: "Só o nome da empresa vai na mensagem; o contato do lead nunca sai do CRM.", tipos: [
      { id: "com:lead.novo", label: "Lead novo" },
      { id: "com:lead.ganho", label: "Lead ganho (contrato pago)" },
      { id: "com:lead.perdido", label: "Lead perdido" },
    ] });
  }
  return out;
}

export function useWaAvisosSetores() {
  return useQuery({
    queryKey: [...KEY, "setores"],
    queryFn: async () => {
      const { data, error } = await supabase.from("wa_avisos_setores").select("setor_id,ativo,grupo_id,grupo_nome,tipos");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os avisos por setor."));
      return new Map(((data as WaAvisoSetor[] | null) ?? []).map((r) => [r.setor_id, r]));
    },
  });
}

export function useSalvarWaAvisoSetor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: WaAvisoSetor) => {
      const { error } = await supabase.rpc("wa_avisos_setor_save", { p_setor: v.setor_id, p_ativo: v.ativo, p_grupo_id: v.grupo_id, p_grupo_nome: v.grupo_nome, p_tipos: v.tipos });
      if (error) throw new FriendlyError(dbError(error, "Não conseguimos salvar os avisos do setor."));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
