# Documentação do Backstage Flow

> **CRM da agência de tráfego pago** — Meta Ads, Google Ads, histórico, saldo, alertas,
> relatórios, dashboard do cliente, tracking/CAPI e Central de Operações.
>
> Estado do sistema: **03/12/2026**. Documentação gerada a partir do código, do banco e das
> 49 etapas do projeto.

---

## Como usar esta documentação

**Se você é o dono (Ander):** comece pelo [Capítulo 1](01-VISAO-GERAL.md) e pelo
[Capítulo 5](05-INTEGRACOES.md). O capítulo 5 tem o passo a passo de cada serviço externo.

**Se você for mexer no sistema:** capítulos [4](04-ARQUITETURA-TECNICA.md),
[3](03-PERMISSOES-E-PAPEIS.md) e [6](06-DADOS-PRIVACIDADE-SEGURANCA.md).

**Se você quiser saber o que falta:** [Capítulo 7](07-PENDENCIAS.md) — 70 itens, com quem
resolve cada um.

---

## Os capítulos deste documento

| # | Capítulo | O que tem |
|---|---|---|
| 1 | [Visão geral](01-VISAO-GERAL.md) | O que é o produto, para quem é, o que entrega, a arquitetura em uma tela, a stack, como o projeto está organizado |
| 2 | [Mapa do sistema](02-MAPA-DO-SISTEMA.md) | Todas as telas do menu, na ordem real: o que cada uma faz, de onde vêm os dados, quem pode usar |
| 3 | [Papéis e permissões](03-PERMISSOES-E-PAPEIS.md) | Os 7 papéis, a matriz das 24 permissões, quem enxerga quais clientes, as permissões da Central |
| 4 | [Arquitetura técnica](04-ARQUITETURA-TECNICA.md) | Banco, Edge Functions, agendadores, prazos de guarda, testes, publicação, o que está no ar e o que não está |
| 5 | [Conectar os serviços externos](05-INTEGRACOES.md) | **Passo a passo de cada conexão**: Meta Ads, Google Ads, Google Cloud, Sheets, Agenda, WhatsApp (3 modos), Resend, Vercel, Anthropic, Supabase, MCP |
| 6 | [Dados, privacidade e segurança](06-DADOS-PRIVACIDADE-SEGURANCA.md) | O que é guardado, por quanto tempo, quem vê, LGPD, o que o CRM nunca faz |
| 7 | [Pendências em aberto](07-PENDENCIAS.md) | 70 itens, organizados por assunto, com quem resolve cada um |
| 8 | [Glossário](08-GLOSARIO.md) | As palavras do negócio, do jeito que o sistema as usa |

---

## Fatos do sistema em números

| | |
|---|---|
| Telas no menu | 23, em 5 grupos |
| Papéis | 7 |
| Permissões | 24 (do CRM) + 4 (da Central) |
| Tabelas no banco | 138 |
| Edge Functions | 25 |
| Agendadores (cron) | 23 |
| Plataformas de anúncio | 2 (Meta Ads, Google Ads) |
| Etapas documentadas | 49 |
| Testes de navegador | ~120 arquivos |
| Testes de unidade | 557 passando |
| Itens em aberto | 70 |

---

## Onde fica a documentação original

| O quê | Onde |
|---|---|
| Cada etapa do projeto, com o porquê de cada decisão | `docs/etapa-XX-*/` |
| Como trabalhar no projeto | `docs/claude/COMO-TRABALHAR.md` |
| Estado atual, histórico e decisões | `docs/claude/ESTADO-ATUAL.md`, `docs/claude/HISTORICO.md` |
| As regras do dono | `CLAUDE.md` |
| Glossário de domínio | `docs/DOMINIO.md` |
| Lista viva de pendências | `docs/PENDENCIAS.md` |
| Script de volta atrás | `supabase/rollback/` |

---

*Documentação gerada por `scripts/gerar-pdf-documentacao.mjs`. Para regerar o PDF:*
`node scripts/gerar-pdf-documentacao.mjs`
