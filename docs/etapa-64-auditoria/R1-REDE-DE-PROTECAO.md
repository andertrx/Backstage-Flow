# Etapa 64 — R1: Rede de proteção (05/12/2026)

Branch: `claude/refatoracao-64` (o site no ar **não** mudou: ele é publicado pela branch `claude/meta-google-ads-dashboard-8g4wfg`).

**MÓDULO ANALISADO:** verificação do código e publicação das Edge Functions (achados A1 e A2 da 64.0.6).

## SITUAÇÃO ANTERIOR
- Nenhum teste rodava sozinho; só quando eu rodava.
- O botão do GitHub "Publicar função do Supabase" **nunca funcionou**: testado hoje, falhou com "Access token not provided" (o segredo `SUPABASE_ACCESS_TOKEN` não está cadastrado no GitHub). As publicações eram feitas à mão (CLI na máquina do Ander ou colando um pacote no painel).
- O "exige login" de cada função era escolhido à mão a cada publicação (risco de publicar uma função aberta por engano).
- Não havia registro de qual versão de cada função está no ar.

## ALTERAÇÕES REALIZADAS
| Arquivo | O que é |
|---|---|
| `.github/workflows/verificar.yml` (novo) | A cada envio em `claude/**`: tipos, lint, testes unitários, segredos, build, conferência das funções; funções (Deno: testes + tipos). Testes de navegador em 4 partes na branch da refatoração, em pull request, toda segunda e quando pedidos. Não usa segredos nem publica nada. |
| `scripts/e2e-todos.mjs` (novo) | Roda os 140 testes de navegador (ou uma parte deles) e resume. |
| `supabase/config.toml` (novo) | "Exige login" de cada uma das 26 funções, **igual ao que está no ar hoje** (lido do Supabase). |
| `.github/workflows/publicar-funcao.yml` | Tira a escolha manual do "exige login" (passa a vir do `config.toml`) e mostra o que registrar depois de publicar. |
| `supabase/functions/PUBLICADAS.json` (novo) | Versão e data de cada função no ar (lido do Supabase em 05/12). |
| `scripts/conferir-funcoes.mjs` (novo) | Mostra as funções cujo código mudou depois da última publicação (segue os imports, inclui `_shared` e `packages/shared`). |
| `apps/web/e2e/design.mjs`, `performance.mjs`, `client-report.mjs`, `campaign-builder-esteira.mjs`, `ops-subtarefas-listas.mjs`, `conversas-whatsapp.mjs`, `wa-coex.mjs` | Testes desatualizados ou apressados achados pela verificação (detalhe abaixo). |
| `docs/claude/COMO-TRABALHAR.md`, `docs/PENDENCIAS.md` | Novo jeito de publicar e as pendências do Ander. |

## O QUE A VERIFICAÇÃO JÁ ACHOU (primeira rodada completa)
A bateria completa de navegador nunca tinha rodado inteira de uma vez desde as últimas etapas. Ela achou 5 testes falhando; **nenhum por causa da R1** (a R1 não mexe no site):
| Teste | Causa | O que fiz |
|---|---|---|
| `design` | Esperava o menu sem "Relacionamento" (desatualizado desde a Etapa 57) | Atualizei a lista do menu esperado |
| `performance` | Limite de 15 chamadas no Dashboard; hoje são 17 (Último contato, Etapa 56/57; aviso de saldo, Etapa 59), nenhuma repetida | Limite para 17, com o motivo escrito |
| `client-report` | O robô digitava antes de o site reposicionar o cursor (16 ms); uma pessoa não digita tão rápido | Teste espera o cursor |
| `campaign-builder-esteira` | No GitHub a lista ainda se montava no instante da conferência (passa aqui) | Teste espera o item aparecer |
| `responsive` | No celular o 1º número do Dashboard (Investimento) fica a 1.145 px, abaixo da primeira tela (844 px); acima vêm os cartões da Central, do Monitoramento, os filtros e avisos | **Decisão do Ander (05/12): deixar como está por ora.** O teste passou a conferir que o número aparece ao rolar (e continua conferindo filtros recolhidos, nada vazando para o lado etc.) |

## CONFERÊNCIA DAS FUNÇÕES PUBLICADAS (registro inicial)
- 12 funções com código mais novo no repositório do que no ar. Em 11 delas a diferença está só em partes compartilhadas usadas por **outras** funções (ex.: lista de limites de pedidos, cliente do Meta com ações novas do Criar campanhas) — sem efeito no que elas fazem hoje; vão se igualar quando forem republicadas pelo botão.
- 1 diferença real conhecida: **`meta-builder`** — no ar a v15; no repositório a v16 (Criativos ativos agrupados por vídeo/imagem). **Não publiquei**: o botão do GitHub depende da chave do Supabase (pendência sua) e o pacote (22 arquivos, 206 KB) é grande demais para publicar com segurança pela ferramenta da sessão.

## TESTES
- Local: tipos, lint, unitários, segredos — OK; roteiro de navegador testado numa amostra (4 arquivos, 83 verificações) e nos testes corrigidos (`client-report` 3x seguidas, `design`, `performance`, `campaign-builder-esteira`).
- GitHub, rodada 2 (antes das correções): código ✅, funções ✅, navegador com os 5 testes acima falhando.
- GitHub, rodada 3: apareceram mais 3 testes **apressados** (`ops-subtarefas-listas`, `conversas-whatsapp`, `wa-coex`), que passam aqui e passaram na rodada anterior: o robô conferia antes da tela terminar de carregar. Corrigidos para esperar.
- O roteiro agora repete **uma vez** um teste que falha: se passar, aparece como **"instável"** com aviso no GitHub (não fica escondido); se falhar de novo, é falha.
- **GitHub, rodada 4 (final, commit `5cf923a`):** código ✅, funções ✅, navegador 140 arquivos, 3.204 verificações ok, 0 instáveis, 1 falha: `responsive`.
- **GitHub, rodada 5 (depois da decisão do Dashboard no celular, commit `c9a6516`): tudo verde** — código ✅, funções ✅, navegador **140 arquivos, 3.213 verificações ok, 0 falhas, 0 instáveis**.

## COMPATIBILIDADE
Nada do site, do banco ou das funções no ar foi alterado. O `config.toml` só é usado pelo botão de publicação.

## PERFORMANCE
Não se aplica (sem mudança no produto). Tempo da verificação no GitHub: código ~3 min, funções ~1 min, navegador ~5–8 min por parte (em paralelo).

## RISCOS PENDENTES
- Sem a chave do Supabase no GitHub, a publicação continua manual.
- Repositório ainda **público** no GitHub; se ficar privado, a verificação gasta minutos do plano gratuito (~25 min por envio na branch da refatoração).
- Dashboard no celular: números abaixo da primeira tela, mantido por decisão do Ander (05/12); rever quando quiser.

## ROLLBACK
Apagar `.github/workflows/verificar.yml`, `scripts/e2e-todos.mjs`, `scripts/conferir-funcoes.mjs`, `supabase/config.toml`, `supabase/functions/PUBLICADAS.json` e voltar `publicar-funcao.yml` (`git revert` dos commits da R1). Os 4 testes atualizados podem ser revertidos isoladamente.

## STATUS
Concluído na branch `claude/refatoracao-64`, com 1 pendência sua (chave do Supabase no GitHub).
