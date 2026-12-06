import { lazy, Suspense } from "react";
import { FullPageSpinner } from "@/components/feedback/FullPageSpinner.tsx";
import { createBrowserRouter, Navigate, useLocation, useParams } from "react-router";
import { AppLayout } from "@/components/layout/AppLayout.tsx";
import { ForgotPasswordPage } from "@/features/auth/ForgotPasswordPage.tsx";
import { RedirectIfAuthenticated, RequireAuth, RequirePermission } from "@/features/auth/guards.tsx";
import { LoginPage } from "@/features/auth/LoginPage.tsx";
import { ResetPasswordPage } from "@/features/auth/ResetPasswordPage.tsx";
import { PLATFORM_VIEW_LIST } from "@/features/platforms/logic.ts";
import { CreateLayout } from "@/features/create/CreateLayout.tsx";
import { SettingsIndex, SettingsLayout } from "@/features/settings/SettingsLayout.tsx";
import { ClientHomeOr, RequireReportAccess } from "@/features/client-report/ClientHome.tsx";
import { RouteError } from "./RouteError.tsx";
import { can } from "@backstage/shared";
import { useAuth } from "@/features/auth/AuthProvider.tsx";

/** Endereço das conversas de um cliente: no Tracking → Painel; quem não tem o Tracking (Account Manager, papel Equipe) abre só as conversas dele. */
function ClientConversationsRoute() {
  const { id } = useParams();
  const { profile } = useAuth();
  const { search } = useLocation();
  // Leva junto ?contato=&final=&nome= (a conversa da pessoa da sugestão da IA).
  if (can(profile?.role, "tracking.manage")) return <Navigate to={`/tracking?cliente=${id}&aba=conversas${search.replace(/^\?/, "&")}`} replace />;
  return <ClientConversationsStandalone clientId={id ?? ""} />;
}

/** Endereço antigo de um rascunho de campanha (/criar-campanhas/:id) → endereço novo. */
function RedirectDraft() {
  const { id } = useParams();
  return <Navigate to={`/criar/campanhas/${id}`} replace />;
}

/** Cada página só é baixada quando for aberta (o site abre mais rápido). */
const AccountPage = lazy(() => import("@/features/account/AccountPage.tsx").then((m) => ({ default: m.AccountPage })));
const ClientDetailPage = lazy(() => import("@/features/clients/ClientDetailPage.tsx").then((m) => ({ default: m.ClientDetailPage })));
const ClientReportPage = lazy(() => import("@/features/client-report/ClientReportPage.tsx").then((m) => ({ default: m.ClientReportPage })));
const PublicReportPage = lazy(() => import("@/features/client-report/PublicReportPage.tsx").then((m) => ({ default: m.PublicReportPage })));
/** Etapa 43.2: pré-visualização da tela "Hoje" (fora do menu; a entrada do sistema continua sendo o Dashboard). */
const HojePage = lazy(() => import("@/features/home/HojePage.tsx").then((m) => ({ default: m.HojePage })));
const ClientsPage = lazy(() => import("@/features/clients/ClientsPage.tsx").then((m) => ({ default: m.ClientsPage })));
const ExecutivePage = lazy(() => import("@/features/executive/ExecutivePage.tsx").then((m) => ({ default: m.ExecutivePage })));
const ComparisonPage = lazy(() => import("@/features/comparison/ComparisonPage.tsx").then((m) => ({ default: m.ComparisonPage })));
const MonitoringPage = lazy(() => import("@/features/monitoring/MonitoringPage.tsx").then((m) => ({ default: m.MonitoringPage })));
const ResultsPage = lazy(() => import("@/features/results/ResultsPage.tsx").then((m) => ({ default: m.ResultsPage })));
const CampaignBuilderPage = lazy(() => import("@/features/campaign-builder/CampaignBuilderPage.tsx").then((m) => ({ default: m.CampaignBuilderPage })));
const DraftEditorPage = lazy(() => import("@/features/campaign-builder/DraftEditorPage.tsx").then((m) => ({ default: m.DraftEditorPage })));
const RelacionamentoPage = lazy(() => import("@/features/client-contact/RelacionamentoPage.tsx").then((m) => ({ default: m.RelacionamentoPage })));
const ActiveCreativesPage = lazy(() => import("@/features/active-creatives/ActiveCreativesPage.tsx").then((m) => ({ default: m.ActiveCreativesPage })));
const EsteiraPage = lazy(() => import("@/features/campaign-builder/EsteiraPage.tsx").then((m) => ({ default: m.EsteiraPage })));
const AlertsPage = lazy(() => import("@/features/alerts/AlertsPage.tsx").then((m) => ({ default: m.AlertsPage })));
const OpsLayout = lazy(() => import("@/features/operations/OpsLayout.tsx").then((m) => ({ default: m.OpsLayout })));
const OpsStandalone = lazy(() => import("@/features/operations/OpsLayout.tsx").then((m) => ({ default: m.OpsStandalone })));
const RedirectKeep = lazy(() => import("@/features/operations/OpsLayout.tsx").then((m) => ({ default: m.RedirectKeep })));
const OpsIndexRedirect = lazy(() => import("@/features/operations/OpsLayout.tsx").then((m) => ({ default: m.OpsIndexRedirect })));
const OpsTasksPage = lazy(() => import("@/features/operations/tarefas/TasksPage.tsx").then((m) => ({ default: m.TasksPage })));
const OpsArchivePage = lazy(() => import("@/features/operations/tarefas/ArchivePage.tsx").then((m) => ({ default: m.ArchivePage })));
const OpsMyTasksPage = lazy(() => import("@/features/operations/tarefas/MyTasksPage.tsx").then((m) => ({ default: m.MyTasksPage })));
const OpsClientsRoute = lazy(() => import("@/features/operations/clientes/ClientsPage.tsx").then((m) => ({ default: m.ClientsRoute })));
const OpsCommercialRoute = lazy(() => import("@/features/operations/comercial/CommercialPage.tsx").then((m) => ({ default: m.CommercialRoute })));
const OpsMeetingsRoute = lazy(() => import("@/features/operations/reunioes/MeetingsPage.tsx").then((m) => ({ default: m.MeetingsRoute })));
const OpsEnviosRoute = lazy(() => import("@/features/operations/envios/EnviosPage.tsx").then((m) => ({ default: m.EnviosRoute })));
const OpsNotificationsRoute = lazy(() => import("@/features/operations/notificacoes/NotificationsPage.tsx").then((m) => ({ default: m.NotificationsRoute })));
const OpsDashboardRoute = lazy(() => import("@/features/operations/DashboardPage.tsx").then((m) => ({ default: m.DashboardRoute })));
const OpsSettingsPage = lazy(() => import("@/features/operations/configuracao/OpsSettingsPage.tsx").then((m) => ({ default: m.OpsSettingsPage })));
const SuggestionsPage = lazy(() => import("@/features/tracking/SuggestionsPage.tsx").then((m) => ({ default: m.SuggestionsPage })));
const TrackingHub = lazy(() => import("@/features/tracking/TrackingHub.tsx").then((m) => ({ default: m.TrackingHub })));
const ClientConversationsStandalone = lazy(() => import("@/features/tracking/ConversationsPage.tsx").then((m) => ({ default: m.ConversationsStandalone })));
const WhatsAppCallbackPage = lazy(() => import("@/features/tracking/WhatsAppCallbackPage.tsx").then((m) => ({ default: m.WhatsAppCallbackPage })));
const GoogleAgendaCallbackPage = lazy(() => import("@/features/google-agenda/GoogleAgendaCallbackPage.tsx").then((m) => ({ default: m.GoogleAgendaCallbackPage })));
const SyncPage = lazy(() => import("@/features/sync/SyncPage.tsx").then((m) => ({ default: m.SyncPage })));
const LogsPage = lazy(() => import("@/features/logs/LogsPage.tsx").then((m) => ({ default: m.LogsPage })));
const ReportsPage = lazy(() => import("@/features/reports/ReportsPage.tsx").then((m) => ({ default: m.ReportsPage })));
const CampaignsPage = lazy(() => import("@/features/campaigns/CampaignsPage.tsx").then((m) => ({ default: m.CampaignsPage })));
const PlatformPage = lazy(() => import("@/features/platforms/PlatformPage.tsx").then((m) => ({ default: m.PlatformPage })));
const EntityDetailPage = lazy(() => import("@/features/structure/EntityDetailPage.tsx").then((m) => ({ default: m.EntityDetailPage })));
const DashboardPage = lazy(() => import("@/features/dashboard/DashboardPage.tsx").then((m) => ({ default: m.DashboardPage })));
const AccountsHealthPage = lazy(() => import("@/features/health/AccountsHealthPage.tsx").then((m) => ({ default: m.AccountsHealthPage })));
const GoogleCallbackPage = lazy(() => import("@/features/integrations/GoogleCallbackPage.tsx").then((m) => ({ default: m.GoogleCallbackPage })));
const IntegrationsPage = lazy(() => import("@/features/integrations/IntegrationsPage.tsx").then((m) => ({ default: m.IntegrationsPage })));
const PermissionsPage = lazy(() => import("@/features/settings/PermissionsPage.tsx").then((m) => ({ default: m.PermissionsPage })));
const ContactsPage = lazy(() => import("@/features/contacts/ContactsPage.tsx").then((m) => ({ default: m.ContactsPage })));
const HistoryPage = lazy(() => import("@/features/history/HistoryPage.tsx").then((m) => ({ default: m.HistoryPage })));
const PrivacyPage = lazy(() => import("@/features/legal/LegalPages.tsx").then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import("@/features/legal/LegalPages.tsx").then((m) => ({ default: m.TermsPage })));
const OAuthConsentPage = lazy(() => import("@/features/oauth/OAuthConsentPage.tsx").then((m) => ({ default: m.OAuthConsentPage })));
const UsersPage = lazy(() => import("@/features/users/UsersPage.tsx").then((m) => ({ default: m.UsersPage })));

export const router = createBrowserRouter([
  { path: "/login", errorElement: <RouteError />, element: <RedirectIfAuthenticated><LoginPage /></RedirectIfAuthenticated> },
  { path: "/recuperar-senha", errorElement: <RouteError />, element: <RedirectIfAuthenticated><ForgotPasswordPage /></RedirectIfAuthenticated> },
  { path: "/redefinir-senha", errorElement: <RouteError />, element: <ResetPasswordPage /> },
  // Páginas públicas (sem login) exigidas pelo Google na tela de autorização.
  { path: "/privacidade", errorElement: <RouteError />, element: <Suspense fallback={<FullPageSpinner />}><PrivacyPage /></Suspense> },
  { path: "/termos", errorElement: <RouteError />, element: <Suspense fallback={<FullPageSpinner />}><TermsPage /></Suspense> },
  // Etapa 40: autorização do programa de IA no servidor MCP (exige login; fora do menu, como o login).
  {
    path: "/oauth/consent",
    errorElement: <RouteError />,
    element: (
      <RequireAuth>
        <Suspense fallback={<FullPageSpinner />}>
          <OAuthConsentPage />
        </Suspense>
      </RequireAuth>
    ),
  },
  // Etapa 19.2: dashboard pelo link secreto (sem login).
  {
    path: "/r/:token",
    errorElement: <RouteError />,
    element: (
      <Suspense fallback={<FullPageSpinner label="Abrindo o relatório..." />}>
        <PublicReportPage />
      </Suspense>
    ),
  },
  {
    path: "/",
    errorElement: <RouteError />,
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <ClientHomeOr><DashboardPage /></ClientHomeOr> },
      { path: "hoje", element: <HojePage /> },
      { path: "comparar", element: <RequirePermission permission="internal.view"><ComparisonPage /></RequirePermission> },
      { path: "executivo", element: <RequirePermission permission="internal.view"><ExecutivePage /></RequirePermission> },
      {
        path: "historico",
        element: (
          <RequirePermission permission="internal.view">
            <HistoryPage />
          </RequirePermission>
        ),
      },
      { path: "minha-conta", element: <AccountPage /> },
      // 46.1: o Google devolve a pessoa para cá depois de autorizar o Google Agenda dela
      { path: "google-agenda/retorno", element: <GoogleAgendaCallbackPage /> },
      {
        path: "clientes",
        element: (
          <RequirePermission permission="clients.view">
            <ClientsPage />
          </RequirePermission>
        ),
      },
      {
        path: "clientes/:id",
        element: (
          <RequirePermission permission="clients.view">
            <ClientDetailPage />
          </RequirePermission>
        ),
      },
      // Tracking T5.7: conversas do WhatsApp do cliente (o banco confere: administrador, gestor e Account Manager do cliente)
      {
        path: "clientes/:id/conversas",
        element: (
          <RequirePermission permission="tracking.suggestions">
            <ClientConversationsRoute />
          </RequirePermission>
        ),
      },
      {
        path: "clientes/:id/dashboard",
        element: (
          <RequireReportAccess>
            <ClientReportPage />
          </RequireReportAccess>
        ),
      },
      {
        path: "campanhas",
        element: (
          <RequirePermission permission="internal.view">
            <CampaignsPage />
          </RequirePermission>
        ),
      },
      {
        // "Criar" = rascunhos de campanha e esteira (o Criador de Anúncios saiu em 30/11/2026).
        path: "criar",
        element: (
          <RequirePermission permission="ads.builder">
            <CreateLayout />
          </RequirePermission>
        ),
        children: [
          { index: true, element: <Navigate to="/criar/campanhas" replace /> },
          { path: "campanhas", element: <CampaignBuilderPage /> },
          { path: "campanhas/:id", element: <DraftEditorPage /> },
          { path: "esteira/:id", element: <EsteiraPage /> },
          // O antigo Criador de Anúncios saiu em 30/11/2026: o endereço leva aos rascunhos.
          { path: "anuncios", element: <Navigate to="/criar/campanhas" replace /> },
        ],
      },
      // Etapa 55.2: anúncios ativos com o link do Instagram (mesma permissão da área Criar: admin, gestor, operador).
      {
        path: "criativos-ativos",
        element: (
          <RequirePermission permission="ads.builder">
            <ActiveCreativesPage />
          </RequirePermission>
        ),
      },
      { path: "criar-campanhas", element: <RedirectKeep to="/criar/campanhas" /> },
      { path: "criar-campanhas/:id", element: <RedirectDraft /> },
      { path: "criador-de-anuncios", element: <Navigate to="/criar/campanhas" replace /> },
      ...(["campaign", "ad_group", "ad"] as const).map((level) => ({
        path: `${{ campaign: "campanhas", ad_group: "conjuntos", ad: "anuncios" }[level]}/:id`,
        element: (
          <RequirePermission permission="internal.view">
            <EntityDetailPage key={level} level={level} />
          </RequirePermission>
        ),
      })),
      // Uma tela por plataforma do catálogo (Meta Ads, Google Ads...).
      ...PLATFORM_VIEW_LIST.map((view) => ({
        path: view.path.slice(1),
        element: (
          <RequirePermission permission="internal.view">
            <PlatformPage key={view.id} view={view} />
          </RequirePermission>
        ),
      })),
      {
        path: "monitoramento",
        element: (
          <RequirePermission permission="monitor.view">
            <MonitoringPage />
          </RequirePermission>
        ),
      },
      {
        path: "inteligencia-resultados",
        element: (
          <RequirePermission permission="results.view">
            <ResultsPage />
          </RequirePermission>
        ),
      },
      {
        path: "alertas",
        element: (
          <RequirePermission permission="internal.view">
            <AlertsPage />
          </RequirePermission>
        ),
      },
      // Etapa 36: Central de Operações (permissões próprias, conferidas no banco).
      {
        path: "operacoes",
        element: <OpsLayout />,
        children: [
          { index: true, element: <OpsIndexRedirect /> },
          // 07/11/2026: Painel e Notificações têm menu próprio; os endereços antigos continuam valendo.
          { path: "painel", element: <RedirectKeep to="/painel" /> },
          // T5.17: o aviso "WhatsApp sem conexão" abre a tela de Integrações.
          { path: "whatsapp-conexao", element: <Navigate to="/configuracoes/integracoes" replace /> },
          { path: "minhas-tarefas", element: <OpsMyTasksPage /> },
          { path: "tarefas", element: <OpsTasksPage /> },
          { path: "arquivados", element: <OpsArchivePage /> },
          // 43.6: Comercial e Envios semanais têm menu próprio (/comercial e /envios); os endereços antigos continuam valendo.
          { path: "comercial", element: <RedirectKeep to="/comercial" /> },
          { path: "reunioes", element: <RedirectKeep to="/reunioes" /> },
          { path: "envios", element: <RedirectKeep to="/envios" /> },
          { path: "notificacoes", element: <RedirectKeep to="/notificacoes" /> },
          // 43.7: a aba "Operação" agora é "Onboarding" (o endereço antigo continua valendo, com filtros).
          { path: "onboarding", element: <RedirectKeep to="/onboarding" /> },
          { path: "clientes", element: <RedirectKeep to="/onboarding" /> },
          // 38.2: as Filas ficam dentro de Operação (links antigos continuam funcionando).
          { path: "filas", element: <Navigate to="/onboarding?ver=filas" replace /> },
          { path: "equipe", element: <RedirectKeep to="/configuracoes/central?ver=equipe" /> },
          { path: "configuracoes", element: <RedirectKeep to="/configuracoes/central" /> },
        ],
      },
      // 43.6: módulos separados da Central de Operações (mesmas telas e permissões).
      {
        path: "painel",
        element: (
          <OpsStandalone title="Painel" description="Tudo do dia, de todos, com filtros por setor e pessoa. Separado da Central de Operações.">
            <OpsDashboardRoute />
          </OpsStandalone>
        ),
      },
      {
        path: "notificacoes",
        element: (
          <OpsStandalone title="Notificações" description="Preferências de aviso e aparelhos de cada pessoa. Separado da Central de Operações.">
            <OpsNotificationsRoute />
          </OpsStandalone>
        ),
      },
      { path: "config-central", element: <RedirectKeep to="/configuracoes/central" /> },
      { path: "sincronizacao", element: <RedirectKeep to="/configuracoes/sincronizacao" /> },
      { path: "logs", element: <RedirectKeep to="/configuracoes/logs" /> },
      {
        path: "onboarding",
        element: (
          <OpsStandalone title="Onboarding" description="Clientes liberados pelo Comercial, etapas, Account Manager e filas dos setores. Separado da Central de Operações.">
            <OpsClientsRoute />
          </OpsStandalone>
        ),
      },
      {
        // Etapa 57: há quanto tempo falamos com cada cliente (grupos de WhatsApp). O banco decide quais clientes cada pessoa vê.
        path: "relacionamento",
        element: (
          <OpsStandalone title="Relacionamento" description="Há quanto tempo falamos com cada cliente, pelos grupos de WhatsApp.">
            <RelacionamentoPage />
          </OpsStandalone>
        ),
      },
      {
        path: "reunioes",
        element: (
          <OpsStandalone title="Reuniões" description="Reuniões, Dailies, ata, presença e pendências. Separado da Central de Operações.">
            <OpsMeetingsRoute />
          </OpsStandalone>
        ),
      },
      {
        path: "comercial",
        element: (
          <OpsStandalone title="Comercial" description="Leads e conversão em clientes. Separado da Central de Operações.">
            <OpsCommercialRoute />
          </OpsStandalone>
        ),
      },
      {
        // Etapa 41: envios semanais para grupos de WhatsApp (o CRM guarda a configuração; o envio é pelo WhatsApp conectado ou pelo agente via MCP).
        path: "envios",
        element: (
          <OpsStandalone title="Envios semanais" description="Mensagens semanais para os grupos dos clientes, aprovação e histórico. Separado da Central de Operações.">
            <OpsEnviosRoute />
          </OpsStandalone>
        ),
      },
      {
        // Tracking T3.1: contatos dos clientes (também é a única tela do papel Vendedor).
        path: "contatos",
        element: (
          <RequirePermission permission="contacts.view">
            <ContactsPage />
          </RequirePermission>
        ),
      },
      {
        path: "tracking",
        element: (
          <RequirePermission permission="tracking.view">
            <TrackingHub />
          </RequirePermission>
        ),
      },
      {
        path: "vendas-sugeridas",
        element: (
          <RequirePermission permission="tracking.suggestions">
            <SuggestionsPage />
          </RequirePermission>
        ),
      },
      {
        path: "tracking/whatsapp/retorno",
        element: (
          <RequirePermission permission="tracking.view">
            <WhatsAppCallbackPage />
          </RequirePermission>
        ),
      },
      {
        path: "relatorios",
        element: (
          <RequirePermission permission="reports.generate">
            <ReportsPage />
          </RequirePermission>
        ),
      },
      {
        path: "contas",
        element: (
          <RequirePermission permission="internal.view">
            <AccountsHealthPage />
          </RequirePermission>
        ),
      },
      {
        path: "configuracoes",
        element: (
          <SettingsLayout />
        ),
        children: [
          { index: true, element: <SettingsIndex /> },
          { path: "usuarios", element: <RequirePermission permission="settings.manage"><UsersPage /></RequirePermission> },
          { path: "integracoes", element: <RequirePermission permission="settings.manage"><IntegrationsPage /></RequirePermission> },
          { path: "integracoes/google/callback", element: <RequirePermission permission="settings.manage"><GoogleCallbackPage /></RequirePermission> },
          { path: "permissoes", element: <RequirePermission permission="settings.manage"><PermissionsPage /></RequirePermission> },
          {
            path: "central",
            element: (
              <OpsStandalone title="Configurações da Central" description="Setores, status, etapas do onboarding, tarefas padrão, filas e tipos de reunião.">
                <OpsSettingsPage />
              </OpsStandalone>
            ),
          },
          { path: "sincronizacao", element: <RequirePermission permission="internal.view"><SyncPage /></RequirePermission> },
          { path: "logs", element: <RequirePermission permission="logs.view"><LogsPage /></RequirePermission> },
        ],
      },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
