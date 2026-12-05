import type { ContratoSituacao } from "@backstage/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FriendlyError, friendlyDbError } from "@/lib/errors.ts";
import { supabase } from "@/lib/supabase.ts";
import { toast } from "@/lib/toastStore.ts";

/** Etapa 63.1 — contrato do cliente com a agência. Só o administrador vê (o banco confere). */
export interface Contrato {
  id: string;
  fee_mensal: number;
  moeda: "BRL" | "USD";
  dia_vencimento: number;
  inicio: string;
  fim: string | null;
  renovacao_automatica: boolean;
  reajuste_em: string | null;
  reajuste_obs: string | null;
  observacao: string | null;
  situacao: ContratoSituacao;
  encerrado_em: string | null;
  motivo_saida: string | null;
  motivo_obs: string | null;
  criado_por_nome: string | null;
  created_at: string;
}

export interface ContratoInput {
  fee_mensal: number; moeda: "BRL" | "USD"; dia_vencimento: number; inicio: string; fim: string; renovacao_automatica: boolean;
  reajuste_em: string; reajuste_obs: string; observacao: string;
}

const KEY = ["contratos"] as const;
const erro = (e: { code?: string; message: string }, padrao: string) =>
  new FriendlyError(["22023", "42501", "P0002"].includes(e.code ?? "") ? e.message : friendlyDbError(e, padrao));

export function useContratos(clienteId: string, enabled = true) {
  return useQuery({
    queryKey: [...KEY, clienteId],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("contrato_lista", { p_cliente: clienteId });
      if (error) throw erro(error, "Não conseguimos carregar o contrato.");
      return ((data ?? []) as Contrato[]).map((c) => ({ ...c, fee_mensal: Number(c.fee_mensal) }));
    },
  });
}

export function useMotivosSaida(enabled = true) {
  return useQuery({
    queryKey: [...KEY, "motivos"],
    enabled,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("contrato_motivos");
      if (error) throw erro(error, "Não conseguimos carregar os motivos.");
      return (data ?? []) as { id: string; nome: string }[];
    },
  });
}

function useContratoMutation<T>(fn: (v: T) => Promise<void>, ok: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => toast.success(ok), onSettled: () => qc.invalidateQueries({ queryKey: KEY }) });
}

export function useSalvarContrato() {
  return useContratoMutation(async (v: { clienteId: string; input: ContratoInput }) => {
    const { error } = await supabase.rpc("contrato_salvar", { p_cliente: v.clienteId, p: v.input });
    if (error) throw erro(error, "Não conseguimos salvar o contrato.");
  }, "Contrato salvo.");
}

export function usePausarContrato() {
  return useContratoMutation(async (v: { id: string; pausar: boolean }) => {
    const { error } = await supabase.rpc("contrato_pausar", { p_id: v.id, p_pausar: v.pausar });
    if (error) throw erro(error, "Não conseguimos mudar a situação do contrato.");
  }, "Situação do contrato atualizada.");
}

export function useEncerrarContrato() {
  return useContratoMutation(async (v: { id: string; data: string; motivo: string; obs: string }) => {
    const { error } = await supabase.rpc("contrato_encerrar", { p_id: v.id, p_data: v.data, p_motivo: v.motivo, p_obs: v.obs || null });
    if (error) throw erro(error, "Não conseguimos encerrar o contrato.");
  }, "Contrato encerrado.");
}
