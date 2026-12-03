# 4. Arquitetura técnica

> Referência para quem vai mexer no código ou no banco. Números e nomes conferidos no código em
> **03/12/2026**.

## 4.1 As três camadas

```
INTERFACE (apps/web)          React 19 · TypeScript · Vite 8 · Tailwind 4 · TanStack Query
      │  chama por HTTPS
      ▼
EDGE FUNCTIONS (supabase/functions)   Deno · 25 funções · JWT do Supabase Auth
      │  service role (nunca exposto)
      ▼
BANCO (Supabase Postgres)      ~138 tabelas · RLS em todas · funções private.* (security definer)
      │
      ▼
APIs EXTERNAS                  Meta · Google · Resend · Sheets · Agenda · WhatsApp
```

**Regra de ouro da separação:** a interface **nunca** fala com uma API externa usando chave
secreta. Isso é sempre por uma Edge Function, que guarda a credencial no Vault.

## 4.2 O banco

### Convenções

| Convenção | Regra |
|---|---|
| Tabelas | `public.<snake_case>` |
| Funções de aplicação | `private.<nome>_impl` (security definer, `search_path = ''`) |
| RPCs públicas | Finas: conferem a permissão e chamam a `private.*_impl` |
| Visões | `public.<assunto>_query`, quando a consulta é complexa |
| Soft delete | `archived_at` — **nada é apagado** |
| Dinheiro | Micros: 1 real = 1.000.000 micros. Moeda ISO 4217 (3 letras) |
| Fuso | `America/Sao_Paulo` por padrão, guardado por conta |

### Famílias de tabelas

| Família | Contém |
|---|---|
| `clients`, `client_*` | Cliente, logo, e-mail, portal, relatório |
| `ad_accounts`, `campaigns`, `ad_groups`, `ads` | Estrutura de anúncios |
| `metrics_daily`, `daily_summaries`, `metrics_breakdown_daily` | Números |
| `account_snapshots`, `account_delivery_readings` | Saldo e entrega por conta |
| `monitor_*` | Monitoramento: regras, alertas, execuções, avisos |
| `alerts`, `entity_changes`, `error_logs`, `sync_runs` | Alertas e histórico técnico |
| `ops_*` | Central de Operações: tarefas, reuniões, comercial, equipe |
| `tracking_*` | Tracking: containers, eventos, visitantes, sessões, leads, touchpoints |
| `tracking_capi_*` | Fila e log do envio ao Meta |
| `tracking_wa_*`, `wa_*` | WhatsApp: conexões, conversas, cliques, gatilhos |
| `ri_*` | Inteligência de Resultados (planilha do cliente) |
| `builder_*` | Campaign Builder: rascunhos, modelos, mídia, permissões |

### Tabelas particionadas

`tracking_events` é **particionada por mês** (`partition by range (occurred_at)`), com uma
partição padrão de segurança e criação automática das partições futuras (3 meses à frente, pelo
cron `tracking-partitions`).

> **Consequência prática:** `CREATE INDEX CONCURRENTLY` **não funciona** em tabela particionada.
> É preciso criar o índice na tabela-pai (que se propaga às partições).

### RLS
Ligada em **todas** as tabelas. As políticas implementam o alcance por papel: um gestor só
enxerga os clientes liberados para ele, e isso é aplicado **na consulta**, não na interface.

## 4.3 As Edge Functions

| Função | O que faz | Quem chama |
|---|---|---|
| `sync` | Sincroniza os números das contas (por agendador ou no botão "Sincronizar agora") | Agendador / CRM |
| `ad-accounts` | Conexões com plataformas e vínculo de contas a clientes. **Conferir permissões do token do Meta** | CRM |
| `admin-users` | Gestão de usuários (só administrador ativo) | CRM |
| `track` | **Endpoint público** que recebe os eventos do `t.js` dos sites dos clientes | Navegador do visitante |
| `tracking-destinations` | Configura o envio de conversões ao Meta (API de Conversões) de um site | CRM |
| `capi-sender` | Envia a fila de conversões ao Meta (agenda de 200 por lote) | Agendador |
| `lead-webhook` | Recebe leads de formulários de outros sistemas (ex.: Responde App) | Sistema externo |
| `sales-webhook` | Recebe vendas de sistemas de vendas dos clientes | Sistema externo |
| `client-report-link` | Endpoint **público** do link secreto do dashboard do cliente (`/r/<código>`) | Cliente final |
| `client-report-email` | Envia o e-mail semanal do relatório (Resend) | Agendador |
| `monitor-email` | Envia por e-mail os avisos do monitoramento | Agendador |
| `wa-inbound` | Recebe as mensagens do servidor de WhatsApp **não oficial** | Servidor do WhatsApp |
| `wa-instance` | Conecta o WhatsApp de cada cliente por **QR Code** | CRM |
| `wa-gateway` | Conexão com o gateway do WhatsApp (só administrador) | CRM |
| `wa-health` | A cada 5 min, confere se o WhatsApp de cada cliente continua conectado | Agendador |
| `wa-ai` | Uma vez por dia (3h), a IA lê as conversas e **sugere** vendas | Agendador |
| `whatsapp-webhook` | Endereço que o **Meta** chama a cada mensagem (API oficial) | Meta |
| `google-agenda` | Cada pessoa conecta o **próprio** Google Agenda | CRM |
| `sheets` | Lê as planilhas do Google Sheets (conta de serviço) | Agendador / CRM |
| `mcp` | Servidor MCP de **só leitura** para o Claude Code | Claude Code |
| `meta-builder` | Leituras da conta do Meta e validação de campanha (não cria nada sozinho) | CRM |
| `send` / `ops-push` / `envio-aviso` / `tracking-whatsapp` | Envio de mensagens, Web Push, avisos de aprovação, configuração de WhatsApp | Agendador / CRM |

### Autenticação das Edge Functions
- **Com login:** exigem o JWT do Supabase (`verify_jwt = true`) e conferem o papel.
- **Públicas:** `track`, `client-report-link`, `lead-webhook`, `sales-webhook`,
  `wa-inbound`, `whatsapp-webhook`, `mcp` — protegidas por **segredo** (cabeçalho
  `x-webhook-key`, HMAC-SHA256 no caso do Meta, token anti-CSRF no caso do Google OAuth).
- **Internas:** o agendador do banco chama com `sync_cron_secret`.

## 4.4 Os agendadores (cron)

| Nome | Quando | O que faz |
|---|---|---|
| `scheduled-sync` | Diário | Sincroniza as contas |
| `metrics-daily-partitions` | Diário | Cria as partições futuras de `tracking_events` |
| `tracking-partitions` | Diário | Partições do tracking |
| `tracking-capi` | A cada minuto | Envia a fila de conversões ao Meta |
| `maintenance-cleanup` | Diário, 6h20 | Limpeza (ver 4.5) |
| `monitor-evaluate` | A cada 15 min | Motor de alertas do Monitoramento |
| `monitor-emails` | A cada 5 min | Avisos de monitoramento por e-mail |
| `monitor-digest` | De hora em hora | Resumo do monitoramento |
| `refresh-alerts` | Diário | Atualiza os alertas do sistema |
| `sheets-read` | 8h, 12h e 16h | Lê as planilhas dos clientes |
| `report-emails` | Semanal | E-mail semanal do relatório do cliente |
| `wa-ai` | Diário, 3h | IA sugere vendas |
| `wa-health` | A cada 5 min | Saúde do WhatsApp dos clientes |
| `wa-health-clientes` | — | Saúde do WhatsApp por cliente |
| `wa-messages-purge` | — | Limpa mensagens do WhatsApp conforme o prazo |
| `wa-send` | — | Envia as mensagens do WhatsApp |
| `ops-notify-daily` | Diário | Avisos da Central |
| `ops-due-push` | Diário | Lembrete de tarefa vencida (Web Push) |
| `ops-recurrences` | Diário | Tarefas que se repetem |
| `ops-onboarding-reuniao` | Diário | Lembrete de reunião de onboarding |
| `envio-avisos` | — | Aviso de aprovação de envio |
| `envios-sem-resposta` | — | Envios que ficaram sem resposta |
| `mcp-log-purge` | Diário | Limpa o log do MCP |

## 4.5 O que é apagado e quando

**A regra do projeto é arquivar, não apagar.** A única exceção é a limpeza técnica, que remove
coisas que já não servem para nada — nunca dado de negócio.

| Dado | Prazo |
|---|---|
| `tracking_events` | O prazo que a pessoa escolheu por site: **90, 180, 365 ou 730 dias** (mínimo 30) |
| `tracking_capi_queue` (enviado) | 30 dias |
| `tracking_capi_queue` (descartado) | 90 dias — **exceto compras (Purchase)**, que ficam sempre |
| `tracking_capi_log` | 90 dias |
| `tracking_touchpoints` | **Nunca** — é a origem que liga a venda ao anúncio |
| `sync_runs` | 90 dias (menos os em execução) |
| `account_delivery_readings` | 90 dias |
| `cron.job_run_details` | 7 dias |
| `mcp_call_log` | Conforme a configuração do servidor MCP |
| Conversas do WhatsApp | **Sem prazo** — só o administrador apaga (decisão de 08/11/2026) |
| Histórico de mudanças (`entity_changes`) | **Permanente** |

A limpeza vai em **lotes** (até 50 mil linhas por vez, 10 lotes) para não segurar trava na tabela.

## 4.6 Testes

| Tipo | Onde | Como rodar |
|---|---|---|
| Unidade (front) | `apps/web/src/**/*.test.ts` | `npm run test` |
| Servidor (Deno) | `supabase/functions/**/*.test.ts` | `npm run test:functions` |
| Banco (SQL) | `supabase/tests/*.sql` | Rodar no banco real, dentro de transação desfeita |
| Navegador (E2E) | `apps/web/e2e/*.mjs` (~120 arquivos) | `npm run e2e -w @backstage/web` |
| Tipos | todo o projeto | `npm run typecheck` |
| Segredos | `scripts/check-secrets.mjs` | `npm run check:secrets` — **precisa passar antes de todo commit** |

> **Estado atual (03/12/2026):** 557 testes de unidade passam (224 na interface + 333 no
> pacote compartilhado). Um arquivo de teste falha ao carregar em Windows
> (`packages/shared/src/tracking/colunasConexoes.test.ts`): ele monta o caminho do arquivo
> errado (`C:\C:\...`) e não chega a rodar nenhuma verificação. **É problema de configuração do
> teste, não do código** — falha igual antes e depois das mudanças de dezembro.

## 4.7 Publicação

### Interface (Vercel)
Push na branch de trabalho → a Vercel compila e publica. Projeto `web`.

### Edge Functions
```powershell
supabase functions deploy <nome> --project-ref dkatllzkmlzpginuzvis
```

> **Atenção:** as funções `sync` e `ad-accounts` são grandes e ainda são coladas à mão. Por isso
> **o código no GitHub está mais novo do que o que está no ar** — pendência nº 79.

### Banco
```powershell
supabase db push --project-ref dkatllzkmlzpginuzvis
```

### Antes de todo commit
```powershell
npm run check:secrets
npm run typecheck
npm run test
```

## 4.8 O que está no ar e o que não está

Esta é a parte que mais gera confusão: **o código no GitHub e o sistema em produção às vezes
não são a mesma coisa.**

| Item | GitHub | Produção |
|---|---|---|
| Interface | atualizado | **atualizada** |
| `sync`, `ad-accounts` | mais novas | **versão mais antiga** (pendência 79) |
| `wa-instance` | pronta | **não publicada** (pendência 140) |
| `meta-builder` | v16 | **v14** (pendência 162) |
| 4 migrations do tracking | prontas | **não aplicadas** (pendência 7) |
| `capi-sender` | pronta | **não publicada** (pendência 8) |

A lista completa e atualizada está no [Capítulo 7](07-PENDENCIAS.md).

---

**Anterior:** [Capítulo 3 — Papéis e permissões](03-PERMISSOES-E-PAPEIS.md) ·
**Próximo:** [Capítulo 5 — Conectar os serviços externos](05-INTEGRACOES.md)
