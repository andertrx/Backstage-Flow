# Etapa 64 — R7: Organização do código (06/12/2026)

**MÓDULO ANALISADO:** `apps/web/src/features/operations` (Central de Operações) — achado A14.

## SITUAÇÃO ANTERIOR
71 arquivos soltos numa pasta só (12,5 mil linhas), de assuntos diferentes misturados: tarefas, Comercial, reuniões, envios, WhatsApp, notificações, onboarding, configurações. Nenhum arquivo é gigante (o maior tem 516 linhas); o problema era achar as coisas.

## ALTERAÇÕES REALIZADAS
Só **mover arquivos** e **ajustar os caminhos de import**, feito por uma ferramenta (`scripts/mover-arquivos.mjs`) que acerta o import de todos os arquivos que usam cada peça movida (de dentro e de fora do módulo, inclusive o carregamento sob demanda das telas). Nenhuma linha de lógica foi alterada. O git registrou tudo como renomeação (histórico de cada arquivo preservado).

| Lote | Pastas novas | Arquivos movidos | Imports reescritos |
|---|---|---|---|
| 1 | `comercial/`, `reunioes/`, `envios/`, `whatsapp/`, `notificacoes/` | 25 | 64 em 30 arquivos |
| 2 | `tarefas/`, `clientes/`, `configuracao/` | 38 | 83 em 40 arquivos |

Ficam na raiz do módulo: layout, cabeçalho, busca, atalho, painel (`DashboardPage`/`dashboardApi`), `api.ts`, `origin.ts`.

## DECISÕES (por que não fui além)
- **Não dividi** `DraftEditorPage.tsx` (708 linhas) e `EsteiraPage.tsx` (701): são telas com muita lógica própria; dividir exige mexer em código, não só mover, e o ganho de legibilidade é pequeno perto do risco. Registro como opção, só se o Ander quiser.
- **Não mexi** nos outros módulos (tracking tem 27 arquivos soltos): ficam como possível lote futuro, com o mesmo método.

## TESTES
- Tipos, lint, 377 + 223 testes unitários: OK em cada lote.
- Abertura do site idêntica antes e depois (82 arquivos, 223 KB compactados): o navegador baixa exatamente o mesmo.
- Navegador no GitHub (140 arquivos, 3.213 conferências): lote 1 e lote 2 **verdes**.
- A bateria completa achou 3 testes frágeis, **nenhum causado pela reorganização** (o primeiro falhava igual na versão anterior):
  | Teste | Causa | Correção |
  |---|---|---|
  | `ultimo-contato` | usava "2,4 h atrás" esperando "hoje"; depois da meia-noite em Brasília é "ontem" (o sistema está certo) | usa "1 minuto atrás" |
  | `performance` | zerava a contagem e recarregava antes de a tela assentar; pedidos da página antiga eram somados | espera a tela assentar. Reproduzido (2 de 8 falhavam sob carga) e agora 0 de 24 |
  | `vendas-sugeridas` | lia a faixa de situação e a lista antes de carregarem | espera carregar. 0 de 24 sob carga |

## COMPATIBILIDADE
Rotas, telas, textos, banco e funções do servidor: sem mudança.

## RISCOS PENDENTES
Nenhum conhecido. Quatro documentos históricos de etapas antigas citam os caminhos antigos dos arquivos (são registro do que foi feito na época; não alterei).

## ROLLBACK
`git revert` dos commits `c574f7c` (lote 1) e `a4ba367` (lote 2). Os testes corrigidos são independentes.

## STATUS
Concluído.
