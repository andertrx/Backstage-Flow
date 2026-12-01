import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FriendlyError, friendlyDbError } from "@/lib/errors.ts";
import { supabase } from "@/lib/supabase.ts";
import { callAdAccounts } from "@/features/ad-accounts/api.ts";

// ---------------------------------------------------------------------------
// Listas do que o CRM já tem do Meta (contas, páginas e Instagram), usadas pelo
// "Criar campanhas" e pela esteira. O antigo "Criador de Anúncios" (Etapa 42) foi
// removido em 30/11/2026; este arquivo ficou só com as listas.
// ---------------------------------------------------------------------------

const KEY = ["ads-builder"] as const;

export interface MetaConta {
  id: string;
  name: string;
  external_id: string;
  client_id: string;
  client_name: string;
  business_id: string | null;
  business_name: string | null;
}

/** Contas do Meta que você pode ver (o RLS limita aos clientes liberados), com o cliente e a BM. Só de clientes ativos. */
export function useMetaAccounts() {
  return useQuery({
    queryKey: [...KEY, "contas"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const [a, c] = await Promise.all([
        supabase.from("ad_accounts").select("id, name, external_id, client_id, business_id, business_name").eq("platform_id", "meta").is("unlinked_at", null).order("name").limit(1000),
        // Só clientes ativos (encerrados não aparecem na lista)
        supabase.from("clients").select("id, name").is("excluded_at", null).eq("status", "ativo").order("name").limit(1000),
      ]);
      if (a.error || c.error) throw new FriendlyError(friendlyDbError((a.error ?? c.error)!, "Não conseguimos carregar as contas."));
      const names = new Map(((c.data ?? []) as { id: string; name: string }[]).map((x) => [x.id, x.name]));
      return ((a.data ?? []) as Omit<MetaConta, "client_name">[])
        .filter((x) => names.has(x.client_id))
        .map((x) => ({ ...x, client_name: names.get(x.client_id) as string }));
    },
  });
}

export interface MetaAsset {
  id: string;
  asset_type: "page" | "instagram";
  external_id: string;
  name: string | null;
  parent_external_id: string | null;
}

/** Páginas do Facebook e perfis do Instagram da conta (o CRM atualiza ao vincular a conta). */
export function useAccountAssets(accountId: string | null) {
  return useQuery({
    queryKey: [...KEY, "ativos", accountId],
    enabled: !!accountId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("ad_account_assets").select("id, asset_type, external_id, name, parent_external_id").eq("ad_account_id", accountId!).order("name");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar as páginas e perfis do Instagram."));
      return (data ?? []) as MetaAsset[];
    },
  });
}

/** Busca agora no Meta as páginas e o Instagram da conta (e guarda no CRM). */
export function useRefreshAccountAssets() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (adAccountId: string) => callAdAccounts<{ adAccountId: string; warning: string | null }>({ action: "refresh_assets", adAccountId }),
    onSettled: (_d, _e, adAccountId) => queryClient.invalidateQueries({ queryKey: [...KEY, "ativos", adAccountId] }),
  });
}
