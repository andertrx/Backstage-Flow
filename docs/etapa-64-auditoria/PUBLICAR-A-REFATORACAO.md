# Como a refatoração (R1 a R7) vai para o site no ar — preparado em 06/12/2026

**Estado:** ✅ **publicado em 06/12/2026** (a pedido do Ander). Deploy `dpl_CR3UTwCk4dd9TdCRQm4rDtjrBZ4F` (commit 2c05861) no ar em www.backstageflow.com.br; cabeçalho de cache dos arquivos conferido no site real. Para voltar: Vercel → Deployments → deploy do commit 8af82c6 (`dpl_ByKJDMuop358XkbHXzs3Tht1siDL`) → Promote to Production. As funções do servidor (tempos-limite do R3 e meta-builder v16) **não** foram publicadas: dependem do segredo SUPABASE_ACCESS_TOKEN no GitHub.

## O que existe hoje
- O site público é publicado pela Vercel a partir da branch **`claude/meta-google-ads-dashboard-8g4wfg`** (último deploy de produção: commit `8af82c6`, de 05/12).
- Todo o trabalho R1–R7 está na branch **`claude/refatoracao-64`** (25 commits à frente). A Vercel já construiu uma **pré-visualização** dela (commit `869b875`, estado READY), sem tocar na produção.

## Verificações feitas antes de publicar
| O quê | Resultado |
|---|---|
| A junção precisa de mesclar algo? | **Não.** A branch publicada não recebeu nada novo: é um "avanço direto" (fast-forward), sem conflito possível |
| Verificação automática no GitHub (código, funções, 140 testes de navegador, 3.213 conferências) | **Verde** no último commit de código (`242c416`) |
| Pré-visualização da Vercel | **READY**. Cabeçalhos conferidos nela: arquivos de `/assets` com cache de 1 ano (`immutable`); página inicial com `must-revalidate`; CSP, HSTS e demais cabeçalhos de segurança iguais aos de produção |
| Banco | As migrações R2 (permissões) e R4 (Resultados) **já estão aplicadas** no banco compartilhado e são compatíveis com o site atual e o novo |

## O que muda para quem usa o site
- **Visível:** nada na tela. Só **mais rápido** (abertura ~7% menor; 2ª visita em diante sem reperguntar os arquivos; tela Resultados ~3× mais rápida — esta última já vale hoje, pelo banco).
- **Invisível:** Central de Operações organizada em pastas; verificação automática no GitHub.

## O que NÃO muda com esta publicação
- **Funções do servidor** (limite de tempo nas chamadas ao Meta/Google/e-mail da R3; `meta-builder` v16): continuam como estão no ar. Dependem da chave do Supabase no GitHub (pendência) para serem republicadas.

## Passo a passo (eu executo, depois do "pode publicar")
1. `git push origin claude/refatoracao-64:claude/meta-google-ads-dashboard-8g4wfg` — avanço direto, sem reescrever histórico.
2. A Vercel publica sozinha (≈1 minuto). Eu acompanho até `READY`.
3. Conferência no site real: página inicial abre, `/assets` com cache de 1 ano, login e Dashboard carregam (teste de navegador contra o endereço real, só leitura).
4. Relato do resultado.

## Como desfazer (se algo parecer errado)
- **Mais rápido:** no painel da Vercel → projeto `web` → Deployments → o deploy `8af82c6` (marcado como possível retorno) → **Promote to Production**. Volta em segundos, sem mexer em código.
- **Pelo código:** `git revert` dos commits ou apontar a branch publicada de volta para `8af82c6`.
- O banco não precisa voltar (R2 e R4 funcionam com o site antigo).

## Depois de publicar
- A branch `claude/refatoracao-64` pode ser apagada (opcional) ou mantida para novas refatorações.
- O que fica pendente: chave do Supabase no GitHub (funções), decisões da R8.
