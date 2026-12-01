# 1. Visão geral

> Estado do sistema em **01/12/2026**. Documento gerado a partir do código, do banco e das
> 56 etapas de documentação do projeto.

## 1.1 O que é o Backstage Flow

O Backstage Flow é o **CRM da agência de tráfego pago**. Ele junta, em um sistema só, o que
normalmente vive espalhado em cinco ferramentas diferentes:

1. **Performance das contas de anúncio** — quanto cada campanha gastou, trouxe e custou.
2. **O relacionamento com o cliente** — quem é, o que foi prometido, em que etapa está.
3. **A operação do dia a dia** — tarefas, reuniões, onboarding, comercial.
4. **O tracking dos sites** — de onde veio a visita e qual venda ela gerou.
5. **Ainteligência sobre os resultados** — o perfil do consumidor, lido da planilha do cliente.

O ponto central do produto: **a origem**. Um lead que veio de um anúncio do Meta tem que
continuar ligado ao anúncio que o trouxe, mesmo depois de virar venda. É isso que permite
responder "qual campanha vale o dinheiro" e "quanto pagamos por cliente".

## 1.2 Para quem é

| Papel | O que é | O que enxerga |
|---|---|---|
| **Admin** | O dono da agência | Tudo. Administra usuários, integrações, regras |
| **Gestor** | O gestor de tráfego | Os clientes liberados para ele, anúncios, tracking, relatórios |
| **Operador** | O analista que executa | Clientes liberados, anúncios, tracking, relatórios |
| **Visualizador** | Quem só acompanha | Clientes liberados, apenas leitura |
| **Equipe** | Equipe do cliente (Account Manager) | Só as vendas sugeridas pela IA dos clientes dele |
| **Vendedor** | Equipe de vendas do cliente | Só os contatos dos clientes liberados para ele |
| **Cliente** | O cliente final | O próprio portal, sem nada interno |

A matriz completa está no [Capítulo 3](03-PERMISSOES-E-PAPEIS.md).

## 1.3 O que o sistema entrega

| Entrega | Onde |
|---|---|
| Dashboard com o resumo de todas as contas | Menu → **Dashboard** |
| Cadastro de clientes e vínculo de contas | Menu → **Clientes** |
| Visão por plataforma (Meta Ads, Google Ads) | Menu → **Meta Ads**, **Google Ads** |
| Campanhas, conjuntos e anúncios com números | Menu → **Campanhas** |
| Rascunhos de campanha e esteira de criativos | Menu → **Criar** |
| Relatórios em CSV, Excel e PDF | Menu → **Relatórios** |
| Monitoramento de desempenho com alertas | Menu → **Monitoramento** |
| Perfil comercial por campanha, vindo da planilha | Menu → **Resultados** |
| Tracking, origens e jornada do contato | Menu → **Tracking** |
| Central de Operações (tarefas, reuniões, comercial) | Menu → **Operações** |
| Portal do cliente com link secreto | `cliente → Dashboard do cliente` |
| API de Conversões para o Meta (CAPI) | Automático, pela fila |

## 1.4 Arquitetura em uma tela

```
NAVEGADOR (React + Vite, na Vercel)
  │  React 19 · TanStack Query · Tailwind 4 · TypeScript
  ▼
EDGE FUNCTIONS (Supabase, Deno)
  │  ~30 funções: sync, track, capi-sender, ad-accounts, wa-*, mcp…
  │  Segredos no Supabase Vault (nunca no código)
  ▼
SUPABASE POSTGRES
  │  ~136 tabelas · RLS ligado em todas
  │  Funções private.* (security definer) + RPCs finas
  ▼
APIs EXTERNAS
     Meta Ads (Marketing API v26) · Google Ads (API + OAuth)
     Resend (e-mail) · Google Sheets · Google Agenda · WhatsApp (Meta Cloud / gateway)
```

**Três decisões que valem para tudo:**

1. **Só API oficial.** Nenhum número vem de ler tela ou planilha, exceto a Inteligência de
   Resultados, onde a planilha do cliente é a fonte declarada.
2. **Nada é inventado.** Se a API não devolve o dado, a tela mostra "Informação não disponível
   pela API" ou "—". Nunca uma estimativa.
3. **Nada é apagado.** Arquiva-se, cancela-se, marca-se. O histórico é permanente.

## 1.5 A stack

| Camada | Tecnologia | Onde |
|---|---|---|
| Interface | React 19, TypeScript 5.9, Vite 8 | `apps/web/` |
| Estilo | Tailwind CSS 4, componentes próprios | `apps/web/src/components/ui/` |
| Dados na tela | TanStack Query 5 | `apps/web/src/features/` |
| Ícones | lucide-react | — |
| Código compartilhado | pacote `@backstage/shared` | `packages/shared/` |
| Servidor | Supabase Edge Functions (Deno) | `supabase/functions/` |
| Banco | Supabase Postgres + RLS | `supabase/migrations/` |
| Hospedagem da interface | Vercel (projeto `web`) | — |
| PDF | jspdf + jspdf-autotable | `apps/web/src/features/reports/` |
| Testes de navegador | Playwright | `apps/web/e2e/` (~120 arquivos) |
| Testes de unidade | Vitest | `apps/web/src/**/*.test.ts` |
| Testes de servidor | Deno Test | `supabase/functions/**/*.test.ts` |
| Testes de banco | SQL transacional | `supabase/tests/` |

## 1.6 Como o projeto está organizado

```
Backstage-Flow/
├── apps/web/                    A interface (React)
│   ├── src/features/            Uma pasta por área do produto
│   ├── src/components/          Componentes e layout
│   ├── e2e/                     Testes de navegador (Playwright)
│   └── public/t.js              Script de tracking instalado nos sites dos clientes
├── packages/shared/             Tipos e regras usados pelo front e pelo back
├── supabase/
│   ├── migrations/              Histórico do banco (SQL versionado)
│   ├── functions/               Edge Functions (33)
│   ├── tests/                   Testes de banco
│   └── rollback/                Scripts de volta atrás
├── docs/                        Documentação por etapa (56 pastas)
├── infra/whatsapp-evolution/    Docker Compose do servidor de WhatsApp
└── scripts/                     Utilitários (checagem de segredos, geração de PDF)
```

## 1.7 Onde as coisas estão

| Pergunta | Resposta |
|---|---|
| Quais telas existem? | `apps/web/src/features/` — uma pasta por área |
| Qual a ordem do menu? | `apps/web/src/components/layout/navigation.ts` |
| Quais permissões existem? | `packages/shared/src/constants/permissions.ts` |
| Quais plataformas existem? | `packages/shared/src/platforms/catalog.ts` |
| O que o banco tem? | `supabase/migrations/` (136 tabelas) |
| O que o servidor faz? | `supabase/functions/` (33 funções) |
| O que falta? | `docs/PENDENCIAS.md` (68 itens) — [Capítulo 7](07-PENDENCIAS.md) |

---

**Próximo:** [Capítulo 2 — Mapa do sistema](02-MAPA-DO-SISTEMA.md)
