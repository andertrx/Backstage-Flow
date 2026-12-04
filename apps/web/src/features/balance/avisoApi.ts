import { AVISO_PADRAO, normalizarHorarios } from "@backstage/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FriendlyError, friendlyDbError } from "@/lib/errors.ts";
import { supabase } from "@/lib/supabase.ts";

const KEY = ["saldo-aviso"] as const;

export interface SaldoAvisoConfig { ligado: boolean; dias_antes: number; horarios: string[] }

/** Etapa 59: regra do aviso "Saldos acabando" (uma para a agência toda). */
export function useSaldoAvisoConfig() {
  return useQuery({
    queryKey: [...KEY, "config"],
    queryFn: async (): Promise<SaldoAvisoConfig> => {
      const { data, error } = await supabase.rpc("saldo_aviso_config");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar o aviso de saldo."));
      const r = (data as { ligado: boolean; dias_antes: number; horarios: string[] }[] | null)?.[0];
      return r ? { ligado: r.ligado, dias_antes: Number(r.dias_antes), horarios: normalizarHorarios(r.horarios ?? []) } : { ...AVISO_PADRAO, horarios: [...AVISO_PADRAO.horarios] };
    },
  });
}

export function useSalvarSaldoAviso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (c: SaldoAvisoConfig) => {
      const { error } = await supabase.rpc("saldo_aviso_salvar", { p_ligado: c.ligado, p_dias: c.dias_antes, p_horarios: c.horarios });
      if (error) throw new FriendlyError(["22023", "42501"].includes(error.code ?? "") ? error.message : friendlyDbError(error, "Não conseguimos salvar o aviso de saldo."));
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
  });
}

/** Quando a própria pessoa viu o aviso de cada conta pela última vez. */
export function useSaldoAvisoVisto() {
  return useQuery({
    queryKey: [...KEY, "visto"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("saldo_aviso_visto_lista");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar o aviso de saldo."));
      return Object.fromEntries(((data ?? []) as { ad_account_id: string; visto_em: string }[]).map((r) => [r.ad_account_id, r.visto_em])) as Record<string, string>;
    },
  });
}

export function useMarcarSaldoAvisoVisto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase.rpc("saldo_aviso_visto_marcar", { p_ids: ids });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos registrar que você viu o aviso."));
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: [...KEY, "visto"] }),
  });
}
