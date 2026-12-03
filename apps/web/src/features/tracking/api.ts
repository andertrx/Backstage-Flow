import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Channel, Evidence, TrackingRuleInput } from "@backstage/shared";
import { FriendlyError, friendlyDbError, friendlyFunctionError } from "@/lib/errors.ts";
import { supabase } from "@/lib/supabase.ts";
import type { AttributionModel, AttributionRowInput, ConsentMode, ContainerInput, ContainerStatus, QualityInput } from "./logic.ts";

export interface TrackingContainer {
  id: string;
  client_id: string;
  name: string;
  public_key: string;
  allowed_domains: string[];
  /** 02/12/2026: endereços exatos ("dominio/caminho" ou só "dominio"); vazio = o domínio inteiro. */
  allowed_paths?: string[];
  status: ContainerStatus;
  test_mode: boolean;
  consent_mode: ConsentMode;
  consent_version: string | null;
  retention_days: number;
  created_at: string;
  /** Versão das regras publicada para o script do site (Tracking T2). */
  rules_version: number | null;
  /** T5.26: 'whatsapp' = container técnico só para ligar o WhatsApp de um cliente sem site (nunca é mostrado como site). */
  kind?: "site" | "whatsapp";
  /** T5.35: site excluído (some das listas; o histórico fica guardado e dá para restaurar). */
  excluded_at?: string | null;
  clients: { name: string } | null;
}

export interface OverviewRow {
  container_id: string;
  sessions: number;
  visitors: number;
  pageviews: number;
  events: number;
  paid_sessions: number;
  unknown_origin_sessions: number;
  last_event_at: string | null;
}

export interface TouchpointRow {
  id: number;
  container_id: string;
  occurred_at: string;
  channel: Channel;
  paid: boolean | null;
  evidence: Evidence;
  reason: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  fbclid: string | null;
  gclid: string | null;
  ad_campaign_id: string | null;
  landing_url: string | null;
}

export interface EventRow {
  event_id: string;
  container_id: string;
  event_name: string;
  occurred_at: string;
  page_path: string | null;
  test: boolean;
  touchpoint_id: number | null;
}

const KEY = ["tracking"] as const;

export function useTrackingContainers() {
  return useQuery({
    queryKey: [...KEY, "containers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tracking_containers")
        .select("id, client_id, name, public_key, allowed_domains, allowed_paths, status, test_mode, consent_mode, consent_version, retention_days, created_at, rules_version, kind, excluded_at, clients(name)")
        .order("created_at", { ascending: true });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os containers de tracking."));
      return data as unknown as TrackingContainer[];
    },
  });
}

/** T5.26: liga o WhatsApp de um cliente que não tem site (cria, uma vez, o container técnico escondido e devolve o id). */
export function useWaSemSiteContainer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (clientId: string) => {
      const { data, error } = await supabase.rpc("wa_sem_site_container", { p_client: clientId });
      if (error) throw new FriendlyError(readableDbError(error, "Não conseguimos preparar o WhatsApp deste cliente."));
      return data as string;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

/** 25/11/2026: mais um número de WhatsApp para o mesmo cliente (um recipiente técnico novo por número). */
export function useWaNovoNumeroContainer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (clientId: string) => {
      const { data, error } = await supabase.rpc("wa_novo_numero_container", { p_client: clientId });
      if (error) throw new FriendlyError(readableDbError(error, "Não conseguimos preparar o novo número deste cliente."));
      return data as string;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useTrackingOverview(from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "overview", from.slice(0, 13), to.slice(0, 13)],
    enabled,
    refetchInterval: 60_000,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tracking_overview", { p_from: from, p_to: to });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar o resumo do tracking."));
      return (data ?? []) as OverviewRow[];
    },
  });
}

/** Últimas chegadas com origem (as mais recentes primeiro). */
export function useRecentTouchpoints(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "touchpoints"],
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tracking_touchpoints")
        .select("id, container_id, occurred_at, channel, paid, evidence, reason, utm_source, utm_medium, utm_campaign, fbclid, gclid, ad_campaign_id, landing_url")
        .order("occurred_at", { ascending: false })
        .limit(50);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar as origens."));
      return data as TouchpointRow[];
    },
  });
}

/** Últimos eventos recebidos (os mais recentes primeiro). */
export interface ContactClick { container_id: string; occurred_at: string; canal: "whatsapp" | "whatsapp_grupo" | "outro" }

/** T5.26: cliques no WhatsApp dos últimos 30 dias, separados em "número" e "grupo" (evento Contact do script do site). */
export function useWhatsAppContactClicks(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "contact-clicks"],
    enabled,
    refetchInterval: 120_000,
    queryFn: async () => {
      const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
      const { data, error } = await supabase
        .from("tracking_events")
        .select("container_id, event_name, occurred_at, custom_data, test")
        .eq("event_name", "Contact")
        .gte("occurred_at", since)
        .order("occurred_at", { ascending: false })
        .limit(2000);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os cliques no WhatsApp."));
      return ((data as { container_id: string; event_name: string; occurred_at: string; custom_data: Record<string, unknown> | null; test: boolean }[] | null) ?? [])
        .filter((e) => e.event_name === "Contact" && !e.test && e.occurred_at >= since)
        .map((e): ContactClick => ({
          container_id: e.container_id, occurred_at: e.occurred_at,
          canal: e.custom_data?.canal === "whatsapp_grupo" ? "whatsapp_grupo" : e.custom_data?.canal === "whatsapp" ? "whatsapp" : "outro",
        }));
    },
  });
}

export function useRecentEvents(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "events"],
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => {
      const since = new Date(Date.now() - 3 * 86_400_000).toISOString();
      const { data, error } = await supabase
        .from("tracking_events")
        .select("event_id, container_id, event_name, occurred_at, page_path, test, touchpoint_id")
        .gte("occurred_at", since)
        .order("occurred_at", { ascending: false })
        .limit(50);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os eventos."));
      return data as EventRow[];
    },
  });
}

/** T5.35: exclui um site (some da lista, o script para, o histórico fica). O banco exige digitar o nome do site. */
export function useExcludeContainer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase.rpc("tracking_container_exclude", { p_container: id, p_confirmar: name });
      if (error) throw new FriendlyError(error.code === "22023" ? error.message : friendlyDbError(error, "Não conseguimos excluir o site."));
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: KEY }); },
  });
}

/** T5.35: devolve um site excluído para a lista (e reativa o script). */
export function useRestoreContainer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc("tracking_container_restore", { p_container: id });
      if (error) throw new FriendlyError(error.code === "22023" ? error.message : friendlyDbError(error, "Não conseguimos restaurar o site."));
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: KEY }); },
  });
}

export function useSaveContainer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: ContainerInput }) => {
      if (id) {
        const { client_id: _ignored, ...changes } = input;
        const { error } = await supabase.from("tracking_containers").update(changes).eq("id", id);
        if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos salvar o container."));
        return id;
      }
      const { data, error } = await supabase.from("tracking_containers").insert(input).select("id").single();
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos criar o container."));
      return (data as { id: string }).id;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export interface TouchSummary {
  channel: Channel;
  evidence: Evidence;
  paid: boolean | null;
  utm_campaign: string | null;
  ad_campaign_id: string | null;
}

export interface LeadRow {
  id: number;
  container_id: string;
  first_event_name: string;
  first_converted_at: string;
  last_converted_at: string;
  conversions: number;
  purchases: number;
  test: boolean;
  /** Só "tem ou não tem": o hash nunca aparece na tela. */
  has_email: boolean;
  has_phone: boolean;
  first_touch: TouchSummary | null;
  last_touch: TouchSummary | null;
}

const TOUCH_COLS = "channel, evidence, paid, utm_campaign, ad_campaign_id";

/** Últimos leads (quem converteu), com a primeira e a última origem. */
export function useRecentLeads(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "leads"],
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tracking_leads")
        .select(
          `id, container_id, first_event_name, first_converted_at, last_converted_at, conversions, purchases, test, em_hash, ph_hash, ` +
            `first_touch:tracking_touchpoints!tracking_leads_first_touch_id_fkey(${TOUCH_COLS}), ` +
            `last_touch:tracking_touchpoints!tracking_leads_last_touch_id_fkey(${TOUCH_COLS})`,
        )
        .order("last_converted_at", { ascending: false })
        .limit(50);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os leads."));
      return (data as unknown as (Omit<LeadRow, "has_email" | "has_phone"> & { em_hash: string | null; ph_hash: string | null })[]).map(
        ({ em_hash, ph_hash, ...rest }) => ({ ...rest, has_email: em_hash != null, has_phone: ph_hash != null }),
      );
    },
  });
}

export interface JourneyItem {
  kind: "origem" | "evento" | "compra";
  occurred_at: string;
  name: string | null;
  channel: Channel | null;
  paid: boolean | null;
  evidence: Evidence | null;
  reason: string | null;
  campaign: string | null;
  page_path: string | null;
  value_micros: number | null;
  currency: string | null;
  transaction_id: string | null;
  visitor_id: string;
  test: boolean;
}

export function useLeadJourney(leadId: number | null) {
  return useQuery({
    queryKey: [...KEY, "journey", leadId],
    enabled: leadId != null,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tracking_lead_journey", { p_lead_id: leadId });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar a jornada."));
      return (data ?? []) as JourneyItem[];
    },
  });
}

export interface ConversionRow {
  container_id: string;
  currency: string | null;
  leads: number;
  conversions: number;
  purchases: number;
  revenue_micros: number;
}

export function useConversionsSummary(from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "conversions", from.slice(0, 13), to.slice(0, 13)],
    enabled,
    refetchInterval: 60_000,
    placeholderData: (prev) => prev,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tracking_conversions_summary", { p_from: from, p_to: to });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar as conversões."));
      return ((data ?? []) as ConversionRow[]).map((r) => ({ ...r, revenue_micros: Number(r.revenue_micros) }));
    },
  });
}

// -----------------------------------------------------------------------------
// Meta CAPI (34.3)
// -----------------------------------------------------------------------------

export interface Destination {
  id: string;
  container_id: string;
  pixel_id: string;
  has_token: boolean;
  enabled: boolean;
  test_event_code: string | null;
  send_events: string[];
  last_success_at: string | null;
  last_error_at: string | null;
  last_error_message: string | null;
}

export interface CapiOverview {
  destination_id: string;
  pending: number;
  sent_24h: number;
  errors_24h: number;
  discarded_24h: number;
  last_sent_at: string | null;
}

export interface CapiLogRow {
  id: number;
  requested_at: string;
  kind: "envio" | "teste";
  events_count: number;
  test: boolean;
  http_status: number | null;
  events_received: number | null;
  error_message: string | null;
}

/** Configuração do Meta de cada site. O token nunca vem: só "tem token". */
export function useDestinations(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "destinations"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tracking_destinations")
        .select("id, container_id, pixel_id, has_token, enabled, test_event_code, send_events, last_success_at, last_error_at, last_error_message");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar a configuração do Meta."));
      return data as Destination[];
    },
  });
}

export function useCapiOverview(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "capi-overview"],
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tracking_capi_overview");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar o envio ao Meta."));
      return (data ?? []) as CapiOverview[];
    },
  });
}

export function useCapiLog(destinationId: string | null) {
  return useQuery({
    queryKey: [...KEY, "capi-log", destinationId],
    enabled: destinationId != null,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tracking_capi_log")
        .select("id, requested_at, kind, events_count, test, http_status, events_received, error_message")
        .eq("destination_id", destinationId!)
        .order("requested_at", { ascending: false })
        .limit(10);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar o registro de envios."));
      return data as CapiLogRow[];
    },
  });
}

export type DestinationAction =
  | { action: "save"; containerId: string; pixelId: string; token?: string; testEventCode: string | null; sendEvents: string[]; enabled: boolean }
  | { action: "remove_token"; containerId: string }
  | { action: "test"; containerId: string };

/** Tudo que mexe no token passa pelo servidor (Edge Function tracking-destinations). */
export function useDestinationAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: DestinationAction) => {
      const { data, error } = await supabase.functions.invoke("tracking-destinations", { body });
      if (error) throw new FriendlyError(await friendlyFunctionError(error));
      return (data as { data: Record<string, unknown> }).data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

// -----------------------------------------------------------------------------
// WhatsApp (34.5-W): cliques com código de rastreio
// -----------------------------------------------------------------------------

export interface WhatsAppClick {
  id: number;
  container_id: string;
  code: string;
  clicked_at: string;
  status: "clicado" | "lead" | "venda";
  sales: number;
  test: boolean;
  touch: { channel: Channel; evidence: Evidence; utm_campaign: string | null; ad_campaign_id: string | null } | null;
}

export function useWhatsAppClicks(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "whatsapp"],
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tracking_whatsapp_clicks")
        .select("id, container_id, code, clicked_at, status, sales, test, touch:tracking_touchpoints!tracking_whatsapp_clicks_touchpoint_id_fkey(channel, evidence, utm_campaign, ad_campaign_id)")
        .order("clicked_at", { ascending: false })
        .limit(50);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os cliques no WhatsApp."));
      return data as unknown as WhatsAppClick[];
    },
  });
}

// -----------------------------------------------------------------------------
// WhatsApp pela API oficial (34.5-W2): conexão por site e conversas recebidas
// -----------------------------------------------------------------------------

export interface WhatsAppConnection {
  id: string;
  container_id: string;
  phone_number_id: string;
  waba_id: string | null;
  has_app_secret: boolean;
  enabled: boolean;
  last_webhook_at: string | null;
  last_error_at: string | null;
  last_error_message: string | null;
  /** T4.2: "coexistencia" = ligado pelo cadastro oficial do Meta (o número continua no app do celular). */
  mode: "manual" | "coexistencia" | "nao_oficial";
  display_phone: string | null;
  verified_name: string | null;
  /** T5.3: servidor não oficial — a chave do endereço existe (só o final é mostrado). */
  has_inbound_key?: boolean;
  inbound_key_hint?: string | null;
  /** T5.6: guarda o texto 2 dias para a IA ler uma vez por dia (opt-in). */
  store_messages?: boolean;
  store_ack_at?: string | null;
  ai_suggest?: boolean;
  /** T5.23: dias de histórico antigo que entram (0 = nenhum; vazio = tudo). */
  history_days?: number | null;
  /** T5.38: instância deste cliente no servidor de WhatsApp e o último estado conhecido (QR Code por cliente). */
  instance_name?: string | null;
  gateway_state?: "conectado" | "desconectado" | "aguardando_leitura" | "erro" | "desconhecido" | null;
  /** T5.38 fase C: desde quando está no estado atual (conectado ou não). */
  health_since?: string | null;
}

export function useWhatsAppConnections(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "whatsapp-connections"],
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tracking_whatsapp_connections")
        .select("id, container_id, phone_number_id, waba_id, has_app_secret, enabled, last_webhook_at, last_error_at, last_error_message, mode, display_phone, verified_name, has_inbound_key, inbound_key_hint, store_messages, store_ack_at, ai_suggest, history_days, instance_name, gateway_state, health_since")
        .is("excluded_at", null); // conexão excluída não aparece em lugar nenhum
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar as conexões do WhatsApp."));
      return data as WhatsAppConnection[];
    },
  });
}

/** Recipientes que têm um WhatsApp EXCLUÍDO (o cadastro antigo fica guardado e é reaproveitado se o cliente ligar de novo). */
export function useExcludedWhatsAppContainers(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "whatsapp-excluded-containers"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from("tracking_whatsapp_connections").select("container_id").not("excluded_at", "is", null);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar as conexões do WhatsApp."));
      return (data as { container_id: string }[]).map((r) => r.container_id);
    },
  });
}

/** Exclui o WhatsApp (servidor próprio) de UM cliente: some de todas as telas, o número fica livre e o histórico continua guardado. Confirma com EXCLUIR. */
export function useExcludeWhatsApp() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; confirmar: string }) => {
      const { error } = await supabase.rpc("tracking_whatsapp_exclude", { p_id: input.id, p_confirmar: input.confirmar });
      if (error) throw new FriendlyError(error.code === "22023" || error.code === "42501" ? error.message : friendlyDbError(error, "Não conseguimos excluir o WhatsApp."));
    },
    onSuccess: (_d, input) => {
      // some NA HORA da tela (sem esperar o recarregar) e depois confere no banco
      queryClient.setQueryData<WhatsAppConnection[]>([...KEY, "whatsapp-connections"], (old) => (old ?? []).filter((w) => w.id !== input.id));
      void queryClient.invalidateQueries();
    },
  });
}

export interface WhatsAppConversation {
  id: number;
  container_id: string;
  origin: "anuncio_whatsapp" | "site" | "desconhecida";
  ad_id: string | null;
  click_code: string | null;
  first_message_at: string;
  last_message_at: string;
  messages: number;
  status: "conversa" | "lead" | "venda";
  sales: number;
  test: boolean;
  touch: { channel: Channel; evidence: Evidence; utm_campaign: string | null } | null;
}

/** Vendas marcadas em cada conversa da API oficial (valor e nº do pedido), para mostrar ao lado de "Venda". */
export interface WaConversationSale { conversation_id: number; order_id: string | null; value: number | null; currency: string | null; at: string }
export function useWaConversationSales(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "whatsapp-conversation-sales"],
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("wa_conversation_sales");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar as vendas das conversas."));
      return (data ?? []) as WaConversationSale[];
    },
  });
}

export function useWhatsAppConversations(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "whatsapp-conversations"],
    enabled,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tracking_whatsapp_conversations")
        .select("id, container_id, origin, ad_id, click_code, first_message_at, last_message_at, messages, status, sales, test, touch:tracking_touchpoints!tracking_whatsapp_conversations_touchpoint_id_fkey(channel, evidence, utm_campaign)")
        .order("last_message_at", { ascending: false })
        .limit(50);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar as conversas do WhatsApp."));
      return data as unknown as WhatsAppConversation[];
    },
  });
}

export type WhatsAppConnectionAction =
  | { action: "connection_save"; containerId: string; phoneNumberId: string; wabaId: string; appSecret?: string; enabled: boolean }
  | { action: "connection_reveal"; containerId: string }
  | { action: "connection_remove"; containerId: string };

/** Segredo do app e token de verificação só passam pelo servidor (Edge Function tracking-whatsapp → Vault). */
export function useWhatsAppConnectionAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: WhatsAppConnectionAction) => {
      const { data, error } = await supabase.functions.invoke("tracking-whatsapp", { body });
      if (error) throw new FriendlyError(await friendlyFunctionError(error));
      return (data as { data: { webhookUrl?: string; verifyToken?: string | null; removed?: boolean } }).data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

// -----------------------------------------------------------------------------
// T4.2: ligar o WhatsApp pelo cadastro oficial do Meta (Coexistence), com o app do Meta da agência
// -----------------------------------------------------------------------------

/** Para onde o Meta devolve a pessoa depois do cadastro (precisa estar cadastrado no app do Meta). */
export const waReturnUri = () => `${window.location.origin}/tracking/whatsapp/retorno`;
/** Endereço do webhook do app da agência (um só para todos os números ligados por Coexistence). */
export const waAppWebhookUrl = () =>
  `${((import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "https://demonstracao.supabase.co").replace(/\/$/, "")}/functions/v1/whatsapp-webhook?app=1`;

const rpcError = (error: { code?: string; message: string }, fallback: string) =>
  new FriendlyError(["22023", "42501"].includes(error.code ?? "") ? error.message : friendlyDbError(error, fallback));

export interface WaAppSettings {
  app_id: string | null;
  config_id: string | null;
  graph_version: string;
  has_secret: boolean;
  verify_token: string | null;
  ready: boolean;
}

/** Só admin (o banco confere). */
export function useWaAppSettings(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "wa-app-settings"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("wa_app_settings_get");
      if (error) throw rpcError(error, "Não conseguimos carregar o app do Meta.");
      return data as WaAppSettings;
    },
  });
}

export function useSaveWaAppSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { appId: string; configId: string; appSecret: string }) => {
      const { data, error } = await supabase.rpc("wa_app_settings_save", { p_app_id: input.appId, p_config_id: input.configId, p_app_secret: input.appSecret || null });
      if (error) throw rpcError(error, "Não conseguimos salvar o app do Meta.");
      return data as WaAppSettings;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

/** O botão "Ligar WhatsApp Business" só aparece com o app da agência pronto (admin e gestor). */
export function useWaAppReady(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "wa-app-ready"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("wa_app_ready");
      if (error) throw rpcError(error, "Não conseguimos verificar o app do Meta.");
      return data === true;
    },
  });
}

export type CoexAction =
  | { action: "coex_start"; containerId: string; redirectUri: string }
  | { action: "coex_complete"; code: string; state: string; redirectUri: string };

export function useCoexAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CoexAction) => {
      const { data, error } = await supabase.functions.invoke("tracking-whatsapp", { body });
      if (error) throw new FriendlyError(await friendlyFunctionError(error));
      return (data as { data: { url?: string; containerId?: string; displayPhone?: string | null; verifiedName?: string | null; numbers?: number } }).data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

// -----------------------------------------------------------------------------
// Atribuição e qualidade (34.4)
// -----------------------------------------------------------------------------

export type AttributionRow = AttributionRowInput;
export type QualityRow = QualityInput & { container_id: string };

export function useAttribution(from: string, to: string, model: AttributionModel, enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "attribution", from.slice(0, 13), to.slice(0, 13), model],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tracking_attribution", { p_from: from, p_to: to, p_model: model });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos calcular a atribuição."));
      return ((data ?? []) as AttributionRow[]).map((r) => ({ ...r, revenue: r.revenue ?? {} }));
    },
  });
}

export function useTrackingQuality(from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "quality", from.slice(0, 13), to.slice(0, 13)],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tracking_quality", { p_from: from, p_to: to });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos calcular a qualidade do tracking."));
      return (data ?? []) as QualityRow[];
    },
  });
}

/** T5.35 (etapa 4): caminho até a venda — quantas origens a pessoa tocou antes de converter. */
export interface JourneySummaryRow {
  client_id: string;
  leads: number;
  purchases: number;
  toques_0: number;
  toques_1: number;
  toques_2_3: number;
  toques_4p: number;
  media_toques: number | null;
  media_dias: number | null;
  mais_rapido_dias: number | null;
  origem_paga: number;
}

export function useJourneySummary(from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "journey-summary", from.slice(0, 13), to.slice(0, 13)],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tracking_journey_summary", { p_from: from, p_to: to });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos calcular o caminho até a venda."));
      return (data ?? []) as JourneySummaryRow[];
    },
  });
}

// -----------------------------------------------------------------------------
// T5.35 (etapa 5): testador de link — o criativo e o conjunto que o link traz
// -----------------------------------------------------------------------------

export interface AdLinkEntity {
  id: string;
  name: string;
  external_id: string;
  client_id: string;
  creative_type?: string | null;
  thumbnail_url?: string | null;
}

export interface AdLinkLookup {
  campaign: AdLinkEntity | null;
  adset: AdLinkEntity | null;
  ad: AdLinkEntity | null;
  /** O mesmo ID aparece em mais de um cliente: o link, sozinho, não diz de quem é. */
  ambiguo: boolean;
}

/**
 * Procura no CRM a campanha, o conjunto e o criativo (anúncio) que os IDs do link
 * trazem. Só leitura: a RLS das tabelas de estrutura já limita aos clientes liberados.
 */
export function useAdLinkLookup(campaignId: string | null, adsetId: string | null, adId: string | null, enabled: boolean) {
  const key = [campaignId ?? "", adsetId ?? "", adId ?? ""].join("|");
  return useQuery({
    queryKey: [...KEY, "ad-link", key],
    enabled: enabled && Boolean(campaignId || adsetId || adId),
    queryFn: async (): Promise<AdLinkLookup> => {
      const campanha = campaignId
        ? await supabase.from("campaigns").select("id, name, external_id, client_id").eq("external_id", campaignId).limit(5)
        : null;
      const conjunto = adsetId
        ? await supabase.from("ad_groups").select("id, name, external_id, client_id").eq("external_id", adsetId).limit(5)
        : null;
      const anuncio = adId
        ? await supabase.from("ads").select("id, name, external_id, client_id, creative_type, thumbnail_url").eq("external_id", adId).limit(5)
        : null;
      const erro = campanha?.error ?? conjunto?.error ?? anuncio?.error;
      if (erro) throw new FriendlyError(friendlyDbError(erro, "Não conseguimos procurar a campanha do link."));
      const linhas = [...(campanha?.data ?? []), ...(conjunto?.data ?? []), ...(anuncio?.data ?? [])] as AdLinkEntity[];
      const clientes = new Set(linhas.map((l) => l.client_id));
      const um = (dados: AdLinkEntity[] | null) => dados?.[0] ?? null;
      return {
        campaign: um(campanha?.data as AdLinkEntity[] | null),
        adset: um(conjunto?.data as AdLinkEntity[] | null),
        ad: um(anuncio?.data as AdLinkEntity[] | null),
        ambiguo: clientes.size > 1,
      };
    },
  });
}

// -----------------------------------------------------------------------------
// Regras do site sem Tag Manager (Tracking T2): rascunho, publicar e voltar versão
// -----------------------------------------------------------------------------
export interface TrackingRule extends TrackingRuleInput {
  id: string;
  container_id: string;
  position: number;
  enabled: boolean;
  archived_at: string | null;
  updated_at: string;
}

export interface RuleVersion {
  version: number;
  rules_count: number;
  restored_from: number | null;
  published_at: string;
}

const rulesKey = (containerId: string) => [...KEY, "rules", containerId] as const;

/** Regras do site, inclusive as arquivadas (para saber se há mudança não publicada). */
export function useTrackingRules(containerId: string) {
  return useQuery({
    queryKey: rulesKey(containerId),
    queryFn: async () => {
      const { data, error } = await supabase.from("tracking_rules").select("*").eq("container_id", containerId)
        .order("position").order("created_at");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar as regras do site."));
      return data as TrackingRule[];
    },
  });
}

export function useRuleVersions(containerId: string) {
  return useQuery({
    queryKey: [...rulesKey(containerId), "versions"],
    queryFn: async () => {
      const { data, error } = await supabase.from("tracking_rule_versions").select("version, rules_count, restored_from, published_at")
        .eq("container_id", containerId).order("version", { ascending: false }).limit(20);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar as versões publicadas."));
      return data as RuleVersion[];
    },
  });
}

export type RuleAction =
  | { action: "save"; id?: string; input: TrackingRuleInput; position?: number }
  | { action: "update"; id: string; changes: Partial<Pick<TrackingRule, "enabled" | "position">> }
  | { action: "archive"; id: string }
  | { action: "swap"; first: { id: string; position: number }; second: { id: string; position: number } }
  | { action: "publish" }
  | { action: "restore"; version: number };

/** Tudo sobre as regras de um site. O banco confere quem pode (admin e gestor). */
export function useRuleAction(containerId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (a: RuleAction) => {
      const fail = (error: unknown, msg: string) => { throw new FriendlyError(friendlyDbError(error, msg)); };
      if (a.action === "publish" || a.action === "restore") {
        const { error } = a.action === "publish"
          ? await supabase.rpc("tracking_rules_publish", { p_container_id: containerId })
          : await supabase.rpc("tracking_rules_restore", { p_container_id: containerId, p_version: a.version });
        if (error) fail(error, "Não conseguimos publicar as regras.");
        return;
      }
      if (a.action === "save") {
        const { error } = a.id
          ? await supabase.from("tracking_rules").update(a.input).eq("id", a.id)
          : await supabase.from("tracking_rules").insert({ ...a.input, container_id: containerId, position: a.position ?? 0 });
        if (error) fail(error, "Não conseguimos salvar a regra.");
        return;
      }
      if (a.action === "swap") {
        for (const r of [a.first, a.second]) {
          const { error } = await supabase.from("tracking_rules").update({ position: r.position }).eq("id", r.id);
          if (error) fail(error, "Não conseguimos mudar a ordem.");
        }
        return;
      }
      const changes = a.action === "archive" ? { archived_at: new Date().toISOString() } : a.changes;
      const { error } = await supabase.from("tracking_rules").update(changes).eq("id", a.id);
      if (error) fail(error, "Não conseguimos alterar a regra.");
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

// -----------------------------------------------------------------------------
// WhatsApp pelo servidor não oficial (T5.3)
// -----------------------------------------------------------------------------

/** Endereço que o servidor de WhatsApp chama a cada mensagem (a chave vai no cabeçalho x-webhook-key ou em &k=). */
export function waInboundUrl(connectionId: string): string {
  const base = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "https://demonstracao.supabase.co";
  return `${base.replace(/\/$/, "")}/functions/v1/wa-inbound?c=${connectionId}`;
}

export function useWaUnofficialSave() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { containerId: string; phone: string }) => {
      const { data, error } = await supabase.rpc("wa_unofficial_save", { p_container: input.containerId, p_phone: input.phone });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos salvar o número."));
      return data as { id: string; key: string | null };
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useWaUnofficialNewKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc("wa_unofficial_new_key", { p_id: id });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos trocar a chave."));
      return data as string;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useWaUnofficialEnabled() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; enabled: boolean }) => {
      const { error } = await supabase.rpc("wa_unofficial_set_enabled", { p_id: input.id, p_enabled: input.enabled });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos salvar."));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

// -----------------------------------------------------------------------------
// Vendas sugeridas pela IA (T5.6)
// -----------------------------------------------------------------------------

/** Mensagens 22023 do banco já são frases prontas para a pessoa (ex.: "A chave começa com sk-ant-"). */
const readableDbError = (error: unknown, fallback: string) =>
  (error as { code?: string }).code === "22023" ? String((error as { message?: string }).message ?? fallback) : friendlyDbError(error, fallback);

export function useWaStoreMessages() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; on: boolean; ack?: boolean }) => {
      const { error } = await supabase.rpc("wa_unofficial_set_store", { p_id: input.id, p_on: input.on, p_ack: input.ack ?? false });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos salvar."));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

/** T5.23: quantos dias do histórico antigo do aparelho entram ao guardar as conversas (vale para o que chegar depois). */
export function useWaHistoryDays() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; days: number | null }) => {
      const { error } = await supabase.rpc("wa_unofficial_set_history", { p_id: input.id, p_days: input.days });
      if (error) throw new FriendlyError(readableDbError(error, "Não conseguimos salvar o período."));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export interface WaLimparContagem { mensagens: number; pessoas: number; sugestoes: number; conversas_mantidas: number }

/** T5.23: quanto será apagado na limpeza dos dados de conversa do cliente (só administrador). */
export function useWaLimparContagem() {
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc("wa_unofficial_limpar_contagem", { p_id: id });
      if (error) throw new FriendlyError(readableDbError(error, "Não conseguimos contar os dados."));
      return data as WaLimparContagem;
    },
  });
}

/** T5.23: apaga texto, telefone, nome e sugestões do cliente; mantém conversas, vendas marcadas e contagens. Só administrador. */
export function useWaLimpar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc("wa_unofficial_limpar", { p_id: id, p_confirmar: "APAGAR" });
      if (error) throw new FriendlyError(readableDbError(error, "Não conseguimos apagar."));
      return data as { mensagens: number; pessoas: number; sugestoes: number };
    },
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export type HistoricoEscopo = "whatsapp" | "site" | "ambos";
export interface HistoricoContagem {
  whatsapp: { mensagens: number; pessoas: number; sugestoes: number; conversas_apagar: number; conversas_com_venda_mantidas: number };
  site: { eventos: number; visitas: number; visitantes: number; origens: number; leads: number; cliques_whatsapp: number; envios_meta_registro: number; fila_meta_pendente_mantida: number };
  mantidos: { contatos: number; vendas_registradas: number };
}
export interface HistoricoApagado {
  escopo: HistoricoEscopo;
  whatsapp: { mensagens: number; pessoas: number; sugestoes: number; conversas: number };
  site: { eventos: number; visitas: number; visitantes: number; origens: number; leads: number; cliques_whatsapp: number; envios_meta_registro: number };
}

/** 26/11/2026 — "Apagar histórico do cliente" (só administrador): quanto será apagado e o que fica. */
export function useHistoricoContagem() {
  return useMutation({
    mutationFn: async (clientId: string) => {
      const { data, error } = await supabase.rpc("tracking_historico_contagem", { p_client: clientId });
      if (error) throw new FriendlyError(readableDbError(error, "Não conseguimos contar o histórico deste cliente."));
      return data as HistoricoContagem;
    },
  });
}

/** Apaga o histórico do cliente (WhatsApp, site ou os dois), só com a palavra APAGAR. Mantém vendas, contatos e a fila pendente do Meta. */
export function useHistoricoApagar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { clientId: string; escopo: HistoricoEscopo; confirmar: string }) => {
      const { data, error } = await supabase.rpc("tracking_historico_apagar", { p_client: input.clientId, p_escopo: input.escopo, p_confirmar: input.confirmar });
      if (error) throw new FriendlyError(readableDbError(error, "Não conseguimos apagar o histórico."));
      return data as HistoricoApagado;
    },
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export interface WaApagarTudoContagem { mensagens: number; pessoas: number; sugestoes: number; conversas_apagar: number; conversas_com_venda_mantidas: number; conexoes: number }

/** "Apagar tudo deste cliente": quanto será apagado (passo 1). Só administrador. */
export function useWaApagarTudoContagem() {
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc("wa_unofficial_apagar_tudo_contagem", { p_id: id });
      if (error) throw new FriendlyError(readableDbError(error, "Não conseguimos contar os dados."));
      return data as WaApagarTudoContagem;
    },
  });
}

/** "Apagar tudo deste cliente (começar do zero)": apaga mensagens, pessoas, sugestões e conversas sem venda; desliga as conexões. Só administrador, com a palavra APAGAR. */
export function useWaApagarTudo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; confirmar: string }) => {
      const { data, error } = await supabase.rpc("wa_unofficial_apagar_tudo", { p_id: input.id, p_confirmar: input.confirmar });
      if (error) throw new FriendlyError(readableDbError(error, "Não conseguimos apagar."));
      return data as { mensagens: number; pessoas: number; sugestoes: number; conversas: number; conversas_com_venda_mantidas: number; conexoes_desligadas: number };
    },
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

/** IA que sugere vendas, ligada por WhatsApp (empresa). Só liga com "Guardar as conversas" ligado. */
export function useWaAiSuggest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; on: boolean }) => {
      const { error } = await supabase.rpc("wa_unofficial_set_ai", { p_id: input.id, p_on: input.on });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos salvar."));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export interface WaSuggestion {
  id: string;
  client_id: string;
  contact_id: number | null;
  push_name: string | null;
  phone_tail: string | null;
  day: string;
  reason: string;
  confidence: "alta" | "media" | "baixa";
  status: "pendente" | "confirmada" | "descartada";
  decided_at: string | null;
  expires_at: string | null;
  created_at: string;
}

export function useWaSuggestions(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "wa-suggestions"],
    enabled,
    refetchInterval: 120_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tracking_wa_suggestions")
        .select("id, client_id, contact_id, push_name, phone_tail, day, reason, confidence, status, decided_at, expires_at, created_at")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar as vendas sugeridas."));
      return data as WaSuggestion[];
    },
  });
}

export function useWaSuggestionDecide() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; status: "confirmada" | "descartada" | "pendente" }) => {
      const { error } = await supabase.rpc("wa_suggestion_decide", { p_id: input.id, p_status: input.status });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos salvar a decisão."));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...KEY, "wa-suggestions"] }),
  });
}

export interface WaAiSettings {
  enabled: boolean;
  has_key: boolean;
  key_updated_at: string | null;
  model: string;
  last_run_at: string | null;
  last_run_ok: boolean | null;
  last_run_count: number | null;
  last_run_error: string | null;
}

export function useWaAiSettings(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "wa-ai-settings"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("wa_ai_settings")
        .select("enabled, has_key, key_updated_at, model, last_run_at, last_run_ok, last_run_count, last_run_error")
        .maybeSingle();
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar a configuração da IA."));
      return data as WaAiSettings | null;
    },
  });
}

export function useWaAiSave() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { apiKey?: string; enabled?: boolean }) => {
      const { error } = await supabase.rpc("wa_ai_save", { p_api_key: input.apiKey ?? null, p_enabled: input.enabled ?? null });
      if (error) throw new FriendlyError(readableDbError(error, "Não conseguimos salvar a configuração da IA."));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...KEY, "wa-ai-settings"] }),
  });
}

export function useWaAiRemoveKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("wa_ai_remove_key");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos remover a chave."));
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...KEY, "wa-ai-settings"] }),
  });
}

// -----------------------------------------------------------------------------
// QR Code do WhatsApp por cliente (T5.38) — Edge Function wa-instance (o QR só passa por quem está logado)
// -----------------------------------------------------------------------------
export type WaInstanceState = "conectado" | "desconectado" | "aguardando_leitura" | "erro" | "desconhecido";
export interface WaInstanceConnect {
  state: WaInstanceState;
  qr: string | null;
  /** Código de pareamento (quando se pede por código em vez de QR). */
  pairingCode?: string | null;
  /** Número (com 55 e DDD) para o qual o código foi gerado. */
  pairingNumber?: string | null;
  /** Conferência do número no WhatsApp antes do código (27/11/2026). */
  numberCheck?: "confirmado" | "nao_existe" | "indisponivel" | null;
  /** O servidor aceitou o aviso automático? Se não, as mensagens não chegam ao CRM. */
  webhookOk: boolean;
  message: string | null;
}

async function callWaInstance<T>(body: { action: "connect"; connectionId: string; number?: string } | { action: "status" | "logout" | "remove"; connectionId: string }): Promise<T> {
  const { data, error } = await supabase.functions.invoke("wa-instance", { body });
  if (error) throw new FriendlyError(await friendlyFunctionError(error));
  return (data as { data: T }).data;
}

export function useWaInstanceConnect() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { connectionId: string; number?: string }) => callWaInstance<WaInstanceConnect>({ action: "connect", ...input }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useWaInstanceStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (connectionId: string) => callWaInstance<{ state: WaInstanceState; message: string | null }>({ action: "status", connectionId }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useWaInstanceLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (connectionId: string) => callWaInstance<{ state: WaInstanceState }>({ action: "logout", connectionId }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useWaInstanceRemove() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (connectionId: string) => callWaInstance<{ removed: boolean }>({ action: "remove", connectionId }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

/** Cartão do WhatsApp na ficha do cliente (T5.38): diz se a pessoa pode conectar (admin, gestor do cliente ou Account Manager do cliente) e devolve as conexões. */
export interface WaClientCard {
  pode: boolean;
  conexoes: Array<{ id: string; display_phone: string | null; phone_number_id: string; instance_name: string | null; gateway_state: WaInstanceState | null; enabled: boolean; last_webhook_at: string | null }>;
}

export function useWaClientCard(clientId: string | undefined) {
  return useQuery({
    queryKey: [...KEY, "wa-cartao-cliente", clientId],
    enabled: !!clientId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("wa_instance_minha_conexao", { p_client: clientId });
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar o WhatsApp do cliente."));
      return data as WaClientCard;
    },
  });
}

// ---------------------------------------------------------------- 02/12/2026: análise da IA na hora (um cliente)
export interface WaAiManualRun {
  id: string;
  client_id: string;
  requested_at: string;
  status: "rodando" | "concluida" | "falhou";
  analisadas: number | null;
  sugestoes: number | null;
  erro: string | null;
  finished_at: string | null;
  periodo_de?: string | null;
  periodo_ate?: string | null;
  reavaliar?: boolean;
  pendentes?: number | null;
}

/** Última análise manual do cliente; atualiza sozinha enquanto está rodando. */
export function useWaAiLastRun(clientId: string | null) {
  return useQuery({
    queryKey: [...KEY, "wa-ai-manual", clientId],
    enabled: !!clientId,
    refetchInterval: (q) => {
      const r = q.state.data as WaAiManualRun | null | undefined;
      return r?.status === "rodando" && Date.now() - new Date(r.requested_at).getTime() < 30 * 60_000 ? 3000 : false;
    },
    queryFn: async () => {
      const { data, error } = await supabase.from("wa_ai_manual_runs")
        .select("id, client_id, requested_at, status, analisadas, sugestoes, erro, finished_at, periodo_de, periodo_ate, reavaliar, pendentes")
        .eq("client_id", clientId!).order("requested_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos ler a última análise."));
      return (data ?? null) as WaAiManualRun | null;
    },
  });
}

/** Clientes em que a pessoa pode pedir a análise na hora (o banco confere papel, AM e WhatsApp com a IA ligada). */
export function useWaAiRunClients(enabled = true) {
  return useQuery({
    queryKey: [...KEY, "wa-ai-run-clients"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("wa_ai_run_clients");
      if (error) throw new FriendlyError(friendlyDbError(error, "Não conseguimos carregar os clientes."));
      return (data ?? []) as { client_id: string; client_name: string }[];
    },
  });
}

export interface WaAiRunInput { clientId: string; from: string; to: string; reavaliar: boolean }

/** 03/12/2026: quantas conversas a IA leria no período (não lidas, ou todas com "reavaliar") — antes de gastar. */
export function useWaAiCount(i: WaAiRunInput | null) {
  return useQuery({
    queryKey: [...KEY, "wa-ai-count", i?.clientId, i?.from, i?.to, i?.reavaliar],
    enabled: !!i?.clientId && !!i.from && !!i.to,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("wa_ai_count", { p_client: i!.clientId, p_from: i!.from, p_to: i!.to, p_reavaliar: i!.reavaliar });
      if (error) throw new FriendlyError(error.code === "22023" || error.code === "42501" ? error.message : friendlyDbError(error, "Não conseguimos contar as conversas."));
      return (data ?? 0) as number;
    },
  });
}

export function useWaAiRunNow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (i: WaAiRunInput) => {
      const { data, error } = await supabase.rpc("wa_ai_run_now", { p_client: i.clientId, p_from: i.from, p_to: i.to, p_reavaliar: i.reavaliar });
      if (error) throw new FriendlyError(error.code === "22023" || error.code === "42501" ? error.message : friendlyDbError(error, "Não conseguimos pedir a análise."));
      return data as string;
    },
    onSettled: (_d, _e, i) => {
      void queryClient.invalidateQueries({ queryKey: [...KEY, "wa-ai-manual", i.clientId] });
      void queryClient.invalidateQueries({ queryKey: [...KEY, "wa-ai-count", i.clientId] });
    },
  });
}
