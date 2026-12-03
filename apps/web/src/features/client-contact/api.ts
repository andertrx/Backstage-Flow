import { type ContatoLinha } from "@backstage/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FriendlyError, friendlyDbError } from "@/lib/errors.ts";
import { supabase } from "@/lib/supabase.ts";

const KEY = ["ultimo-contato"] as const;

/** Etapa 56: último contato pelos grupos ligados a clientes (o banco devolve só os clientes que a pessoa pode ver). */
export function useUltimoContato(enabled = true) {
  return useQuery({
    queryKey: [...KEY, "lista"],
    enabled,
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("grupo_contato_lista");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar o último contato com os clientes."));
      return (data ?? []) as ContatoLinha[];
    },
  });
}

export interface EquipeNumero { id: string; nome: string; cauda: string; created_at: string; principal: boolean }

/** Números da equipe da agência (só os 8 últimos dígitos ficam guardados). Administrador e gestor leem; só o administrador muda. */
export function useEquipeNumeros(enabled = true) {
  return useQuery({
    queryKey: [...KEY, "equipe"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from("wa_equipe_numeros").select("id, nome, cauda, created_at, principal").is("arquivado_em", null).order("principal", { ascending: false }).order("nome");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os números da equipe."));
      return (data ?? []) as EquipeNumero[];
    },
  });
}

const regra = (error: { code?: string; message: string }, fallback: string) =>
  new FriendlyError(["22023", "42501", "23505", "P0002"].includes(error.code ?? "") ? error.message : friendlyDbError(error, fallback));

export function useSalvarEquipeNumero() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (i: { nome: string; telefone: string; principal?: boolean }) => {
      const { error } = await supabase.rpc("wa_equipe_numero_salvar", { p_nome: i.nome, p_telefone: i.telefone, p_principal: i.principal ?? false });
      if (error) throw regra(error, "Não conseguimos salvar o número.");
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useArquivarEquipeNumero() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("wa_equipe_numero_arquivar", { p_id: id });
      if (error) throw regra(error, "Não conseguimos tirar o número.");
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useTornarPrincipal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("wa_equipe_numero_principal", { p_id: id });
      if (error) throw regra(error, "Não conseguimos marcar o número principal.");
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
  });
}
