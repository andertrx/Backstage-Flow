import { type AutomationsCheck, type CampaignDraft, type CopySet, type CopySetInput, copySetPayload, type TemplateSource } from "@backstage/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FriendlyError, friendlyDbError, friendlyFunctionError } from "@/lib/errors.ts";
import { supabase } from "@/lib/supabase.ts";

// ---------------------------------------------------------------------------
// Fase 35.2 — Campaign Builder (passo 1): permissões por pessoa e rascunhos.
// Nada aqui publica no Meta. As regras vivem no banco (private.builder_*_impl).
// ---------------------------------------------------------------------------

export interface BuilderPermissions {
  ver: boolean;
  criar: boolean;
  editar: boolean;
  publicar: boolean;
}
export interface BuilderDraftRow {
  id: string;
  client_id: string;
  client_name: string;
  ad_account_id: string | null;
  ad_account_name: string | null;
  name: string;
  version: number;
  updated_at: string;
  updated_by_name: string | null;
  /** "esteira" = Esteira de criativos (Fase J.2); "campanha" = campanha nova. */
  kind?: "campanha" | "esteira";
}
export interface BuilderPersonPermission {
  user_id: string;
  nome: string;
  papel: string;
  criar: boolean;
  editar: boolean;
  publicar: boolean;
}

const KEY = ["campaign-builder"] as const;

/** Mensagem do banco quando a regra é nossa (22023/42501/40001); senão, a mensagem amigável. */
function dbError(error: { code?: string; message: string }, fallback: string) {
  return ["22023", "42501", "40001"].includes(error.code ?? "") ? error.message : friendlyDbError(error, fallback);
}

export function useBuilderPermissions() {
  return useQuery({
    queryKey: [...KEY, "minhas"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("builder_my_permissions");
      if (error) throw new FriendlyError(dbError(error, "Não conseguimos carregar suas permissões."));
      return data as BuilderPermissions;
    },
  });
}

export function useBuilderDrafts() {
  return useQuery({
    queryKey: [...KEY, "rascunhos"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("builder_draft_list", { p_client: null });
      if (error) throw new FriendlyError(dbError(error, "Não conseguimos carregar os rascunhos."));
      return (data as BuilderDraftRow[] | null) ?? [];
    },
  });
}

export function useCreateDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (v: { name: string; clientId: string; adAccountId: string; data?: unknown }) => {
      const { data, error } = await supabase.rpc("builder_draft_save", {
        p_id: null, p_version: null, p_client: v.clientId, p_account: v.adAccountId, p_name: v.name, p_data: v.data ?? {},
      });
      if (error) throw new FriendlyError(dbError(error, "Não conseguimos criar o rascunho."));
      return data as { id: string; version: number };
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...KEY, "rascunhos"] }),
  });
}

export function useArchiveDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("builder_draft_archive", { p_id: id });
      if (error) throw new FriendlyError(dbError(error, "Não conseguimos arquivar o rascunho."));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...KEY, "rascunhos"] }),
  });
}

export function useUnarchiveDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("builder_draft_unarchive", { p_id: id });
      if (error) throw new FriendlyError(dbError(error, "Não conseguimos desfazer o arquivamento."));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...KEY, "rascunhos"] }),
  });
}

/** Só administrador. */
export function useBuilderPeople(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "pessoas"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("builder_permissions_list");
      if (error) throw new FriendlyError(dbError(error, "Não conseguimos carregar as pessoas."));
      return (data as BuilderPersonPermission[] | null) ?? [];
    },
  });
}

export function useSaveBuilderPermission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (p: { user_id: string; criar: boolean; editar: boolean; publicar: boolean }) => {
      const { error } = await supabase.rpc("builder_permission_save", { p_user: p.user_id, p_create: p.criar, p_edit: p.editar, p_publish: p.publicar });
      if (error) throw new FriendlyError(dbError(error, "Não conseguimos salvar a permissão."));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...KEY, "pessoas"] }),
  });
}

export interface BuilderDraftFull {
  id: string;
  client_id: string;
  ad_account_id: string | null;
  name: string;
  data: unknown;
  version: number;
  updated_at: string;
}

export function useBuilderDraft(id: string | undefined) {
  return useQuery({
    queryKey: [...KEY, "rascunho", id],
    enabled: !!id,
    // O editor guarda a própria cópia; só carrega uma vez ao abrir.
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("builder_draft_get", { p_id: id });
      if (error) throw new FriendlyError(dbError(error, "Não conseguimos abrir o rascunho."));
      return data as BuilderDraftFull;
    },
  });
}

/** Salva o conteúdo do rascunho. Devolve a nova versão. Conflito (outra pessoa salvou antes) vira erro com a mensagem do banco. */
export async function saveDraftData(input: { id: string; version: number; name: string; data: unknown }) {
  const { data, error } = await supabase.rpc("builder_draft_save", {
    p_id: input.id, p_version: input.version, p_client: null, p_account: null, p_name: input.name, p_data: input.data,
  });
  if (error) {
    const e = new FriendlyError(dbError(error, "Não conseguimos salvar o rascunho."));
    (e as FriendlyError & { conflict?: boolean }).conflict = error.code === "40001";
    throw e;
  }
  return data as { id: string; version: number; updated_at: string };
}

/** Moeda e nome da conta do rascunho (para escrever o orçamento na moeda certa; nunca se soma moedas). */
export function useDraftAccount(accountId: string | null | undefined) {
  return useQuery({
    queryKey: [...KEY, "conta", accountId],
    enabled: !!accountId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("ad_accounts").select("id, name, currency, external_id").eq("id", accountId!).maybeSingle();
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar a conta."));
      return data as { id: string; name: string; currency: string; external_id: string } | null;
    },
  });
}

export interface AccountListItem { id: string; name: string; detail?: string }
export interface AccountLists {
  pixels: AccountListItem[];
  customAudiences: AccountListItem[];
  savedAudiences: AccountListItem[];
  /** Listas que o Meta não devolveu (ex.: falta de permissão): a tela avisa em vez de mostrar "vazio". */
  failed: ("pixels" | "customAudiences" | "savedAudiences")[];
}

/** Pixels e públicos da conta de anúncio, lidos do Meta pelo servidor (só leitura). */
export function useAccountLists(adAccountId: string | null | undefined) {
  return useQuery({
    queryKey: [...KEY, "listas", adAccountId],
    enabled: !!adAccountId,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("meta-builder", { body: { action: "account_lists", adAccountId } });
      if (error) throw new FriendlyError(await friendlyFunctionError(error));
      return (data as { data: AccountLists }).data;
    },
  });
}

export interface DraftValidation {
  ok: boolean;
  message: string | null;
  code: number | null;
  subcode: number | null;
  permission: boolean;
  scope: "campaign";
}

/** Pergunta ao Meta se a campanha do rascunho seria aceita (sem criar nada). O rascunho precisa estar salvo. */
export function useValidateDraft() {
  return useMutation({
    mutationFn: async (draftId: string) => {
      const { data, error } = await supabase.functions.invoke("meta-builder", { body: { action: "validate", draftId } });
      if (error) throw new FriendlyError(await friendlyFunctionError(error));
      return (data as { data: DraftValidation }).data;
    },
  });
}

export interface PublishItemRow {
  kind: "campanha" | "conjunto" | "criativo" | "anuncio";
  local_id: string;
  name: string;
  position: number;
  status: "pendente" | "criado" | "falhou" | "pulado";
  meta_id: string | null;
  confirmed: boolean;
  effective_status: string | null;
  error_code: number | null;
  error_message: string | null;
  /** Leitura de volta das automações do Meta (Fase J.1). */
  automations_check?: AutomationsCheck | null;
}
export interface PublishOperationRow {
  id: string;
  status: "processando" | "concluida" | "parcial" | "falhou";
  summary: { campanhas?: number; conjuntos?: number; anuncios?: number };
  error_message: string | null;
  created_at: string;
  finished_at: string | null;
  publish_items: PublishItemRow[];
}

/** Publicações deste rascunho (a mais recente primeiro), com cada objeto criado no Meta. */
export function usePublishHistory(draftId: string | undefined) {
  return useQuery({
    queryKey: [...KEY, "publicacoes", draftId],
    enabled: !!draftId,
    queryFn: async () => {
      const { data, error } = await supabase.from("publish_operations")
        .select("id, status, summary, error_message, created_at, finished_at, publish_items(kind, local_id, name, position, status, meta_id, confirmed, effective_status, error_code, error_message, automations_check)")
        .eq("draft_id", draftId!).order("created_at", { ascending: false });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos ler as publicações."));
      return ((data ?? []) as unknown as PublishOperationRow[]).map((o) => ({ ...o, publish_items: [...o.publish_items].sort((x, y) => x.position - y.position) }));
    },
  });
}

/** Cria a campanha no Meta (tudo PAUSADO). `operationKey` repetido devolve a mesma publicação (nunca cria duas vezes). */
export function usePublishDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { draftId: string; operationKey: string }) => {
      const { data, error } = await supabase.functions.invoke("meta-builder", { body: { action: "publish", ...input } });
      if (error) throw new FriendlyError(await friendlyFunctionError(error));
      return (data as { data: { operation: { id: string; status: string } | null; repeated: boolean } }).data;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, "publicacoes"] }),
  });
}

/** Arquivo do Drive. Largura e altura vêm do próprio Drive (quando ele sabe). */
export interface DriveFileRow { id: string; name: string; mimeType: string; size: number | null; width?: number | null; height?: number | null }

export interface DriveListing {
  folder: { id: string; name: string };
  folders: { id: string; name: string }[];
  images: DriveFileRow[];
  /** Vídeos MP4/MOV (até 500 MB). Pode faltar em respostas antigas. */
  videos?: DriveFileRow[];
  /** Arquivos de outros tipos que não aparecem. */
  others: number;
}

/** Lista uma pasta do Google Drive (link ou ID). Só enxerga o que foi compartilhado com a conta de serviço do CRM. */
export function useDriveList() {
  return useMutation({
    mutationFn: async (folder: string) => {
      const { data, error } = await supabase.functions.invoke("meta-builder", { body: { action: "drive_list", folder } });
      if (error) throw new FriendlyError(await friendlyFunctionError(error));
      return (data as { data: DriveListing }).data;
    },
  });
}

/** Miniatura da imagem escolhida (null se o Drive não tiver). */
export function useDriveThumb(fileId: string | null) {
  return useQuery({
    queryKey: [...KEY, "miniatura", fileId],
    enabled: !!fileId,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("meta-builder", { body: { action: "drive_thumb", fileId } });
      if (error) throw new FriendlyError(await friendlyFunctionError(error));
      return (data as { data: { thumbnail: string | null } }).data.thumbnail;
    },
  });
}

export interface TargetingHit { id: string; label: string; detail?: string }

/** Busca interesses ou cidades no próprio Meta (só leitura). */
export function useTargetingSearch(adAccountId: string | null | undefined, kind: "interest" | "city") {
  return useMutation({
    mutationFn: async (q: string): Promise<TargetingHit[]> => {
      const { data, error } = await supabase.functions.invoke("meta-builder", { body: { action: "targeting_search", adAccountId, kind, q } });
      if (error) throw new FriendlyError(await friendlyFunctionError(error));
      const rows = (data as { data: { results: { id?: string; key?: string; name: string; detail?: string }[] } }).data.results;
      return rows.map((r) => ({ id: String(r.id ?? r.key), label: r.name, detail: r.detail }));
    },
  });
}

export interface LeadFormOption { id: string; name: string; status: string }

/** Formulários de cadastro de uma página. Se o Meta não liberar, a tela cai para o campo manual. */
export function useLeadForms(adAccountId: string | null | undefined, pageId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "formularios", adAccountId, pageId],
    enabled: enabled && !!adAccountId && /^\d{5,30}$/.test(pageId),
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("meta-builder", { body: { action: "lead_forms", adAccountId, pageId } });
      if (error) throw new FriendlyError(await friendlyFunctionError(error));
      return (data as { data: { forms: LeadFormOption[] } }).data.forms;
    },
  });
}

export interface IgMediaItem { id: string; caption: string; type: string; permalink: string; date: string; thumbnail: string }

/** Posts recentes do Instagram vinculado (para promover um post que já existe). Se o Meta não liberar, a mensagem explica. */
export function useIgMedia(adAccountId: string | null | undefined, igUserId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "posts-instagram", adAccountId, igUserId],
    enabled: enabled && !!adAccountId && /^\d{5,30}$/.test(igUserId),
    staleTime: 2 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("meta-builder", { body: { action: "ig_media", adAccountId, igUserId } });
      if (error) throw new FriendlyError(await friendlyFunctionError(error));
      return (data as { data: { media: IgMediaItem[] } }).data.media;
    },
  });
}

// ---------------------------------------------------------------------------
// Fase J.2 — Esteira de criativos
// ---------------------------------------------------------------------------

export interface AccountAdSet {
  id: string;
  external_id: string;
  name: string;
  effective_status: string | null;
  campaign: { external_id: string; name: string; effective_status: string | null } | null;
}

/** Conjuntos da conta que o CRM já sincroniza do Meta (pelo RLS: só quem tem acesso ao cliente). */
export function useAccountAdSets(adAccountId: string | null | undefined) {
  return useQuery({
    queryKey: [...KEY, "conjuntos", adAccountId],
    enabled: !!adAccountId,
    staleTime: 2 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("ad_groups")
        .select("id, external_id, name, effective_status, first_seen_at, campaign:campaigns(external_id, name, effective_status, start_date, first_seen_at)")
        .eq("ad_account_id", adAccountId!).order("last_seen_at", { ascending: false }).limit(300);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os conjuntos da conta."));
      // Campanhas da mais recente para a mais antiga; dentro da campanha, conjuntos em ordem alfabética.
      const rows = (data ?? []) as unknown as (AccountAdSet & { first_seen_at?: string; campaign: (AccountAdSet["campaign"] & { start_date?: string | null; first_seen_at?: string }) | null })[];
      const when = (r: (typeof rows)[number]) => `${r.campaign?.start_date ?? ""}|${r.campaign?.first_seen_at ?? r.first_seen_at ?? ""}`;
      return rows.sort((a, b) => when(b).localeCompare(when(a)) || (a.campaign?.name ?? "").localeCompare(b.campaign?.name ?? "", "pt-BR") || a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
    },
  });
}

/** Anúncios de um conjunto (para escolher o anúncio-modelo). */
export function useAdSetAds(adGroupId: string | null | undefined) {
  return useQuery({
    queryKey: [...KEY, "anuncios-do-conjunto", adGroupId],
    enabled: !!adGroupId,
    staleTime: 2 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("ads").select("external_id, name, effective_status").eq("ad_group_id", adGroupId!).order("last_seen_at", { ascending: false }).limit(100);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os anúncios do conjunto."));
      return (data ?? []) as { external_id: string; name: string; effective_status: string | null }[];
    },
  });
}

export interface AdSetInfo {
  id: string; name: string; campaignId: string; campaignName: string; destinationType: string; optimizationGoal: string; effectiveStatus: string;
  check: AutomationsCheck;
}
export interface AdTemplate {
  pageId: string; instagramId: string; bodies: string[]; titles: string[]; description: string; link: string; cta: string; urlTags: string;
  /** Rastreamento do anúncio-modelo (pixel), como está lá; [] = nada marcado. */
  trackingSpecs: Record<string, unknown>[];
  /** Onde o modelo põe o vídeo vertical; null = o modelo não separa por posicionamento. */
  verticalPlacements: { facebook_positions: string[]; instagram_positions: string[] } | null;
  adName: string;
}

async function callBuilder<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("meta-builder", { body });
  if (error) throw new FriendlyError(await friendlyFunctionError(error));
  return (data as { data: T }).data;
}

/** Lê no Meta o destino e as automações do conjunto escolhido (só leitura; o conjunto nunca é alterado). */
export function useAdSetInfo() {
  return useMutation({ mutationFn: (v: { adAccountId: string; adSetId: string }) => callBuilder<AdSetInfo>({ action: "adset_info", ...v }) });
}

/** Lê do Meta os textos, títulos, página, Instagram, link e botão de um anúncio que já existe. */
export function useAdTemplate() {
  return useMutation({ mutationFn: (v: { adAccountId: string; adId: string }) => callBuilder<AdTemplate>({ action: "ad_template", ...v }) });
}

/** Envia UM arquivo do Drive ao Meta (o vídeo espera o processamento, até ~90 s). */
export function prepareMedia(draftId: string, fileId: string) {
  return callBuilder<{ kind: "video"; id: string; thumbnail: string } | { kind: "image"; hash: string }>({ action: "media_prepare", draftId, fileId });
}

// ---------------------------------------------------------------------------
// Fase J.3 — Biblioteca de textos (pacotes por cliente)
// ---------------------------------------------------------------------------

/** Pacotes de texto de um cliente (pelo RLS). Arquivados só quando pedido. */
export function useCopySets(clientId: string | null | undefined, archived = false) {
  return useQuery({
    queryKey: [...KEY, "pacotes", clientId, archived],
    enabled: !!clientId,
    queryFn: async () => {
      let q = supabase.from("builder_copy_sets")
        .select("id, client_id, name, bodies, titles, description, link, cta, url_tags, messages, version, archived_at, updated_at")
        .eq("client_id", clientId!).order("name");
      q = archived ? q.not("archived_at", "is", null) : q.is("archived_at", null);
      const { data, error } = await q;
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar a biblioteca de textos."));
      return (data ?? []) as CopySet[];
    },
  });
}

export function useSaveCopySet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string | null; version: number | null; clientId: string; input: CopySetInput }) => {
      const { data, error } = await supabase.rpc("builder_copy_set_save", {
        p_id: v.id, p_version: v.version, p_client: v.id ? null : v.clientId, p_name: v.input.name.trim(), p_data: copySetPayload(v.input),
      });
      if (error) throw new FriendlyError(dbError(error, "Não conseguimos salvar o pacote."));
      return data as { id: string; version: number };
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, "pacotes"] }),
  });
}

export function useArchiveCopySet() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; archive: boolean }) => {
      const { error } = await supabase.rpc("builder_copy_set_archive", { p_id: v.id, p_archive: v.archive });
      if (error) throw new FriendlyError(dbError(error, "Não conseguimos arquivar o pacote."));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, "pacotes"] }),
  });
}

// ---------------------------------------------------------------------------
// Fase J.5 — Modelos de campanha
// ---------------------------------------------------------------------------

export interface BuilderTemplate {
  id: string; name: string; description: string; objective: string; source: TemplateSource; data: unknown; version: number; archived_at: string | null; updated_at: string;
}

export function useTemplates() {
  return useQuery({
    queryKey: [...KEY, "modelos"],
    queryFn: async () => {
      const { data, error } = await supabase.from("builder_templates").select("id, name, description, objective, source, data, version, archived_at, updated_at").is("archived_at", null).order("name");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os modelos de campanha."));
      return (data ?? []) as BuilderTemplate[];
    },
  });
}

export function useSaveTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (v: { name: string; description: string; source: TemplateSource; data: unknown }) => {
      const { data, error } = await supabase.rpc("builder_template_save", { p_id: null, p_version: null, p_name: v.name.trim(), p_description: v.description.trim(), p_source: v.source, p_data: v.data });
      if (error) throw new FriendlyError(dbError(error, "Não conseguimos salvar o modelo."));
      return data as { id: string; version: number };
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, "modelos"] }),
  });
}

export function useArchiveTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; archive: boolean }) => {
      const { error } = await supabase.rpc("builder_template_archive", { p_id: v.id, p_archive: v.archive });
      if (error) throw new FriendlyError(dbError(error, "Não conseguimos arquivar o modelo."));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [...KEY, "modelos"] }),
  });
}

/** Campanhas da conta que o CRM sincroniza (para escolher qual copiar). */
export function useAccountCampaigns(adAccountId: string | null | undefined) {
  return useQuery({
    queryKey: [...KEY, "campanhas", adAccountId],
    enabled: !!adAccountId,
    staleTime: 2 * 60_000,
    queryFn: async () => {
      // Da mais recente para a mais antiga: data de início no Meta; sem data, quando o CRM viu a campanha pela primeira vez.
      const { data, error } = await supabase.from("campaigns").select("external_id, name, effective_status").eq("ad_account_id", adAccountId!)
        .order("start_date", { ascending: false, nullsFirst: false }).order("first_seen_at", { ascending: false }).limit(300);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar as campanhas da conta."));
      return (data ?? []) as { external_id: string; name: string; effective_status: string | null }[];
    },
  });
}

/** Lê uma campanha do Meta (só leitura) e devolve o rascunho + o que não deu para copiar. */
export function useImportCampaign() {
  return useMutation({ mutationFn: (v: { adAccountId: string; campaignId: string }) => callBuilder<{ draft: CampaignDraft; notes: string[] }>({ action: "campaign_import", ...v }) });
}

export interface VideoUploadStep {
  status: "enviando" | "processando" | "pronto" | "falhou";
  sent: number;
  total: number;
  error: string | null;
  /** O mesmo arquivo já tinha sido enviado a esta conta: reaproveitado. */
  reused: boolean;
  videoId?: string;
  thumbnail?: string;
}

/** Fase J.4: avança o envio em partes de UM vídeo do Drive (a tela chama de novo até ficar pronto). */
export function videoUploadStep(draftId: string, fileId: string) {
  return callBuilder<VideoUploadStep>({ action: "video_upload_step", draftId, fileId });
}

// ---------------------------------------------------------------- 55.2: criativos ativos com o link do Instagram
export interface ActiveAd { id: string; name: string; adSetName: string; campaignName: string }
/** assetKey (55.4): os arquivos do criativo ("v:..." vídeos, "i:..." imagens); vazio se o Meta não devolveu. */
export interface ActivePost { mediaId: string; permalink: string | null; assetKey?: string; thumbnail: string; ads: ActiveAd[] }
export interface ActiveCreatives { posts: ActivePost[]; withoutPost: (ActiveAd & { thumbnail: string })[]; totalAds: number; truncated: boolean }

/** Anúncios ATIVOS da conta (ou de uma campanha) com o link do post no Instagram. Lido no Meta na hora (nada é gravado). */
export function useActiveCreatives(adAccountId: string | null, campaignId: string | null) {
  return useQuery({
    queryKey: [...KEY, "criativos-ativos", adAccountId, campaignId],
    enabled: !!adAccountId,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: () => callBuilder<ActiveCreatives>({ action: "active_creatives", adAccountId, campaignId }),
  });
}
