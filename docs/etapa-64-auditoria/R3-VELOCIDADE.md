# Etapa 64 — R3: Velocidade sem mudar regras (06/12/2026)

**MÓDULO ANALISADO:** carregamento do site e chamadas das funções a serviços externos (achados A8, A9, A10; A17 avaliado).

## SITUAÇÃO ANTERIOR
- Arquivos do site saíam com `cache-control: max-age=0, must-revalidate`: a cada visita o navegador perguntava de novo por 75–127 arquivos.
- A abertura levava código de outras telas (esteira, modelos, relatório do cliente) porque o pacote compartilhado era carregado inteiro: **76 arquivos, 919 KB, 239 KB compactados**.
- Chamadas ao Meta, Google, Resend e Google Agenda sem limite de tempo: uma chamada travada segurava a função até o Supabase encerrá-la (as "sincronizações interrompidas").

## ALTERAÇÕES REALIZADAS
| Arquivo | Mudança |
|---|---|
| `apps/web/vercel.json` | `/assets/*` com `Cache-Control: public, max-age=31536000, immutable`. Conferido: todo arquivo de `/assets` tem a marca da versão no nome (um arquivo novo = nome novo). O `index.html`, `sw.js`, `t.js` etc. continuam sem cache longo. |
| `packages/shared/package.json` | `"sideEffects": false` (conferido: nenhum arquivo do pacote faz algo sozinho ao ser carregado). |
| `supabase/functions/_shared/http.ts` | Limites: Meta/Google 45 s, arquivo ao Meta 110 s, e-mail/Agenda 20 s; `tempoEsgotado()`. |
| `_shared/platforms/meta/client.ts`, `google/client.ts`, `google/oauth.ts` | Limite em toda chamada. Se o tempo acabar **no meio da resposta**, vira erro "Não conseguimos falar com o Meta/Google agora" — nunca resposta vazia (evita gravar "sem dados" por engano). JSON inválido sem ser tempo continua como antes. |
| `monitor-email`, `client-report-email`, `envio-aviso`, `google-agenda` | Limite de 20 s; o erro cai no caminho que já existia ("falhou", "Não conseguimos falar com o Resend agora"). |
| `_shared/platforms/meta/limite_test.ts` (novo) | 6 testes. |
| `scripts/medir-abertura.mjs` (novo) | Mede o peso da abertura. |
| `apps/web/vite.config.ts` | Servidor de teste local lê a regra de cabeçalhos das páginas (`/(.*)`), não a 1ª da lista. |
| `apps/web/e2e/google-agenda.mjs` | Espera o e-mail aparecer no cartão. |

**Não feito (avaliado):** tirar o "tempo real" do Supabase (153 KB). A biblioteca oficial não permite criar o cliente sem ele; exigiria trocar por pedaços internos da biblioteca — risco maior que o ganho. Fica de fora.

## PERFORMANCE (mesma máquina, mesmo roteiro da 64.0.4, processador 4× mais lento, mediana de 3)
| | Antes | Depois |
|---|---|---|
| Abertura (arquivos / sem compactar / compactado) | 76 / 919 KB / **239 KB** | 82 / 857 KB / **223 KB** (−16 KB, −62 KB de código) |

| Tela | Abrir do zero antes → depois | Navegar antes → depois |
|---|---|---|
| Dashboard | 2,04 s → **1,83 s** | 0,35 → 0,21 s |
| Clientes | 1,35 → 1,29 s | 0,25 → 0,21 s |
| Campanhas | 1,55 → 1,44 s | 0,24 → 0,23 s |
| Meta Ads | 2,08 → **1,43 s** | 0,28 → 0,23 s |
| Central de Operações | 2,28 → **1,70 s** | 0,28 → 0,20 s |
| Relatórios | 1,86 → **1,38 s** | 0,27 → 0,20 s |
| Monitoramento | 1,56 → 1,44 s | 0,30 → 0,22 s |
| Tracking | 1,96 → **1,62 s** | 0,30 → 0,23 s |

Observações honestas: a medição local tem variação natural (dezenas de ms); o ganho do **cache de 1 ano** não aparece aqui (o servidor local não usa a configuração da Vercel) — ele vale da 2ª visita em diante no site real, depois de publicado. O **limite de tempo** só vale no servidor depois que as funções forem republicadas (depende da chave do Supabase no GitHub).

## TESTES
- Tipos, lint, unitários (377 + 223), segredos: OK.
- Funções (Deno): 315 testes OK (6 novos); tipos das 26 funções OK.
- Navegador (GitHub, rodada do commit `2457b17`): o teste `security` falhou porque o servidor de teste lia a **1ª** regra do `vercel.json` (agora é a do cache). Corrigido em `vite.config.ts` para ler a regra das páginas.
- **Navegador (GitHub, rodada nova do commit `74598ce`): tudo verde** — 140 arquivos, 3.213 verificações ok, 0 falhas; 1 instável (`google-agenda`, passou na 2ª tentativa: conferia o cartão antes do e-mail carregar) — teste ajustado para esperar.

## COMPATIBILIDADE
Nenhuma regra, tela ou mensagem mudou. Mensagens de erro iguais às de antes. Nada do banco foi alterado.

## RISCOS PENDENTES
- Limite de 45 s: se alguma consulta legítima ao Meta demorar mais que isso, ela passa a falhar (antes esperava). Medimos: a rodada inteira de sincronização leva ~25 s em média; uma chamada isolada de 45 s é sinal de travamento. Acompanhar depois de publicar.
- As funções só ganham o limite quando forem republicadas.

## ROLLBACK
`git revert` do commit da R3 (`2457b17`); para o cache, basta tirar a entrada `/assets/(.*)` do `vercel.json`.

## STATUS
Concluído na branch `claude/refatoracao-64` (site: vale quando juntar na branch publicada; funções: quando republicar).
