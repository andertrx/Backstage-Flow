# 2. Mapa do sistema

> Todas as telas do menu lateral, na ordem real, com o que cada uma faz, de onde vêm os dados
> e quem pode usar. A ordem do menu é **fixa** e está no código, em
> `apps/web/src/components/layout/navigation.ts`.

## 2.1 Os cinco grupos do menu

| Grupo | Para que serve |
|---|---|
| **Visão geral** | O panorama: o que aconteceu e com quem |
| **Operações** | O dia a dia da agência: tarefas, reuniões, clientes, vendas |
| **Anúncios** | As contas, as campanhas e a criação de novas |
| **Análise** | O que os números significam: relatórios, monitoramento, origens |
| **Sistema** | Configuração: usuários, integrações, sincronização, logs |

---

## 2.2 Visão geral

### Dashboard (`/`)
A tela de entrada. Mostra o resumo consolidado: gasto, resultados e a variação em relação ao
período anterior, com faixa de alerta quando algo saiu do padrão.

- **Dados:** das tabelas de métricas diárias (`metrics_daily`), populate pelo agendador.
- **Quem vê:** admin, gestor, operador, visualizador. A equipe e o vendedor não têm menu.
- **Por que importa:** é a única tela que responde "está tudo bem?" em menos de um minuto.

### Clientes (`/clientes`)
O cadastro de cada cliente da agência, e a ficha completa de cada um.

- **Dados:** `clients` e, dentro de cada ficha, as contas de anúncio, campanhas, leads,
  contatos, relatórios e a ficha do tracking.
- **Ações:** cadastrar, editar, vincular contas de anúncio, desativar, excluir.
- **Quem vê:** quem tem `clients.view` — e **só os clientes liberados para a pessoa**. O banco
  aplica essa regra em toda consulta; não é só esconder o botão.
- **Regra:** cliente desativado continua no banco, com histórico. Ver `docs/CLIENTE-DESATIVADO.md`.

### Contas de anúncio (`/contas`)
A lista de **todas** as contas de anúncio conectadas, de todas as plataformas.

- **Dados:** `ad_accounts` + `account_snapshots` (saldo, orçamento, status).
- **Agrupamento:** por plataforma, depois por BM (Meta) ou MCC (Google).
- **Diferença importante:** aqui é a visão **da agência**. Na ficha do cliente, é a visão
  **daquele cliente**.

---

## 2.3 Operações

Esta é a Central de Operações (Etapa 36): um módulo **independente**, que não altera os módulos
de anúncios. As permissões dele são próprias, conferidas **por pessoa** no banco.

### Painel operacional (`/painel`)
Um resumo da operação: tarefas vencidas, reuniões da semana, clientes em cada etapa do funil.
Nome antigo: "Painel" — foi renomeado para não confundir com o Dashboard de anúncios.

### Central de Operações (`/operacoes`)
O coração da operação, com abas: **Tarefas**, **Clientes**, **Equipe**, **Configurações**.

- Tarefas com subtarefa, repetição, responsável, prazo e histórico.
- Fila de onboarding: um cliente entra aqui e vai avançando de etapa.
- Comercial: funil, ganhos e perdidos.
- Equipe: quem tem qual permissão da Central.

**Quem vê:** admin sempre; os demais, quem tiver a permissão da Central (`ops.access` e
variantes). O **vendedor** não tem menu — entra direto nos Contatos.

### Reuniões (`/reunioes`)
Agenda de reuniões, com ligação opcional com o **Google Agenda** de cada pessoa.

- **Dados:** `ops_meetings`, e o Google Agenda quando a pessoa conecta o dela.
- **Conexão:** cada pessoa conecta o **próprio** Google Agenda (função `google-agenda`). Não há
  uma agenda da empresa única.

### Onboarding (`/onboarding`)
A ficha de entrada de um cliente novo: o que foi combinado, o que falta, quem é o responsável.

### Comercial (`/comercial`)
O funil comercial: em Negociação, Proposta Enviada, Contrato Pago, Perdido.

**Regra da etapa 38:** o comercial é separado da operação. Um cliente só entra na operação
quando o comercial o libera ("Liberar para a operação", em Contrato Pago).

### Contatos (`/contatos`)
As **pessoas** — não os eventos. Cada contato tem origem, perfil, etapa e vendas.

- **Diferença para "lead":** o lead é um evento ("alguém preencheu um formulário"). O contato é
  uma pessoa. Um lead vira contato automaticamente; um contato pode existir sem lead.
- **Nomes:** telefone (em hash), nome do WhatsApp, origem (site, WhatsApp, anúncio, manual).
- **Quem vê:** `contacts.view`. O vendedor vê **só** os contatos dos clientes liberados para ele.

### Envios semanais (`/envios`)
O envio de mensagens em massa do WhatsApp para grupos, com aprovação antes de ir.

- **Fluxo:** a pessoa monta o envio → precisa de aprovação → o agendador dispara.
- **Públicos marcados:** "Pessoas a marcar" define quem recebe a marcação azul no WhatsApp.
- **Aviso de aprovação:** chega no aparelho (Web Push) e por e-mail (função `envio-aviso`).

### Notificações (`/notificacoes`)
O sino da Central: avisos de aprovação, tarefas vencidas, convites.

### Vendas sugeridas (`/vendas-sugeridas`)
Tela separada **só para o papel Equipe** (Account Manager do cliente). Os demais papéis veem as
sugestões dentro da aba do Tracking.

---

## 2.4 Anúncios

### Meta Ads (`/meta-ads`) e Google Ads (`/google-ads`)
Uma tela por plataforma, gerada a partir do **catálogo** (`packages/shared/src/platforms/catalog.ts`).
As duas telas mostram a mesma estrutura, mudando o que a plataforma oferece.

| | Meta Ads | Google Ads |
|---|---|---|
| Como entra | Token colado (`ads_read` + `business_management`) | Login OAuth do Google |
| Agrupador | Business Manager (BM) | MCC (conta administradora) |
| Nível entre campanha e anúncio | Conjunto de anúncios | Grupo de anúncios |
| Dinheiro da conta | **Saldo** (pré-pago) | **Orçamento** |
| Alcance, leads, mensagens | Sim | Não (a API não devolve) |
| Resultado principal | Leads | Conversões |

> **Regra do saldo:** "disponível" é sempre **dinheiro real**. Conta paga no cartão = R$ 0,00.
> Limite de gastos e limite do cartão **nunca** aparecem como saldo.
> Ver `docs/etapa-07-verificacao-saldo/`.

### Campanhas (`/campanhas`)
A lista de campanhas de todas as contas, com os indicadores de cada uma.

- **Dados:** `campaigns`, `ad_groups`, `ads` e as métricas diárias.
- **Nível:** campaign → conjunto/grupo → anúncio. O conjunto é o nível que o Meta usa para
  otimizar; por isso as métricas de resultado aparecem nele.

### Criativos ativos (`/criativos-ativos`)
Anúncios ativos com o **link do Instagram** de cada criativo (Etapa 55.2).

- Entra no menu quando a função `meta-builder` com a ação `active_creatives` estiver publicada.
- **Situação atual:** a função v16 precisa ser colada no painel do Supabase — está na
  [lista de pendências](07-PENDENCIAS.md).

### Criar (`/criar`)
A área de criação. Tem duas abas:

1. **Criar campanhas** — rascunhos completos (campanha → conjuntos → anúncios), com validação
   pelo Meta antes de publicar.
2. **Esteira de criativos** — vídeos e imagens grandes, com upload em partes para o Drive.

**Regra dura:** o que é publicado sai **PAUSADO**. O CRM nunca publica campanha rodando.

---

## 2.5 Análise

### Relatórios (`/relatorios`)
Exportação em CSV, Excel e PDF, por cliente e por período.

- A **frase do resumo** do relatório é editável por cliente, com marcadores que o sistema
  preenche (número real, nome do resultado). Pode ser desligada também no e-mail.
- Ver `docs/etapa-19-dashboard-cliente/CORRECAO-2026-10-13-FRASE-DO-RESUMO.md`.

### Monitoramento (`/monitoramento`)
Acompanha os resultados e avisa quando algo sai do padrão.

- **Motor:** agendado a cada 15 minutos (`monitor-evaluate`), respeita a frequência configurada.
- **Alertas:** têm gravidade, responsável, comentário, providência e resolução.
- **Só alertas críticos** por padrão (`monitor_settings.min_severity`).
- **Comparativos:** alertas, campanhas, conjuntos, anúncios, criativos e contas em níveis.
- **Notificações:** sino próprio, e-mail pela função `monitor-email`, resumo diário.

### Resultados (`/inteligencia-resultados`)
A **Inteligência de Resultados**: o perfil comercial do consumidor (lojista, sacoleiro,
consumidor…), lido da planilha do cliente.

- **A planilha do cliente é a fonte.** O CRM lê e guarda o que precisa; não recalcula.
- **Abas:** Visão geral, um por perfil, Planilha, e **Qualidade dos dados**.
- **Conexão:** conta de serviço do Google, com a chave no Vault (`google_sheets_key`).
- **Privacidade:** o contato fica em **hash**; o nome da pessoa não é guardado.

### Alertas (`/alertas`)
A central de alertas do sistema (distinta do Monitoramento): queda de resultado, conta
desativada, saldo, sincronização com erro.

### Tracking (`/tracking`)
O tracking dos sites dos clientes. É o módulo mais denso; tem abas por assunto:

| Aba | O que mostra |
|---|---|
| Resumo | Visão geral do tracking de todos os sites |
| Sites | Cada site (container), com o código de instalação e a saúde |
| Origens | De onde vieram as visitas (canal, campanha, anúncio) |
| Leads | Eventos de conversão com os dados de contato |
| WhatsApp | Cliques no WhatsApp, conversas e a saúde do número |
| Sugestões | Vendas sugeridas pela IA |

---

## 2.6 Sistema

### Configurações (`/configuracoes`)
A Configurações é unificada e tem abas, cada uma com a permissão que já exigia:

| Aba | Permissão | O que tem |
|---|---|---|
| **Usuários** | `settings.manage` | Criar usuários, mudar papéis |
| **Integrações** | `settings.manage` | Meta, Google, Sheets, Agenda, WhatsApp, e-mail |
| **Papéis e permissões** | `settings.manage` | Quem vê o quê, por papel |
| **Central** | admin ou `ops.admin` | Configuração da Central de Operações |
| **Sincronização** | `internal.view` | Estado e execução das sincronizações |
| **Logs** | `logs.view` | Logs do sistema (o gestor vê só as sincronizações) |

**A tela de Integrações é o ponto de partida de qualquer serviço externo** — está detalhada no
[Capítulo 5](05-INTEGRACOES.md).

---

## 2.7 Os scripts de tracking nos sites dos clientes

Não são telas do CRM, mas são parte do produto.

### `t.js` (`apps/web/public/t.js`)
O script que o cliente instala no site dele. Ele:

- captura eventos (visita, clique, envio de formulário, clique no WhatsApp);
- **hasheia no navegador** os dados pessoais (SHA-256) antes de qualquer envio;
- guarda a visita e a origem (UTMs, click IDs);
- respeita o consentimento (LGPD): no modo "aguardar", os eventos ficam na fila do navegador
  até a pessoa consentir;
- monta o código de referência do WhatsApp (`(ref. K7Q2M9)`) para ligar a conversa à origem.

O script é **tolerante a falhas**: nunca quebra o site do cliente. Se der erro, o evento se
perde — o site continua funcionando.

---

**Anterior:** [Capítulo 1 — Visão geral](01-VISAO-GERAL.md) ·
**Próximo:** [Capítulo 3 — Papéis e permissões](03-PERMISSOES-E-PAPEIS.md)
