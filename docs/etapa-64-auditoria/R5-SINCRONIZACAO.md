# Etapa 64 — R5: Sincronização mais leve (06/12/2026)

**MÓDULO ANALISADO:** gravação das métricas e da estrutura na sincronização (achado A12). **Resultado: medido hoje, já está leve — nenhuma alteração feita.**

## SITUAÇÃO ANTERIOR (da auditoria 64.0.2)
`ingest_metrics_daily` com média de 0,4–0,6 s por lote e gravação de `ads` com 0,4 s. Médias acumuladas desde 25/08, misturando a época em que a sincronização regravava tudo (corrigido em 08/11) com o presente.

## O QUE FOI MEDIDO HOJE
1. **Reenvio de 1.232 linhas iguais** de métricas diárias (conta mais movimentada), numa transação **desfeita** no fim: **44 ms** (a 1ª vez 128 ms, aquecimento). Resultado: 0 inseridas, 0 atualizadas, **1.232 inalteradas** — a regra "nada mudou = não regrava" funciona.
2. **Gravações reais pós-zerar estatísticas:** anúncios 5 ms, alcance 3 ms, execuções 1–2 ms (primeiras chamadas depois de zerar).
3. **Contadores de atualização em ~14 h (400 sincronizações):**

| Tabela | Atualizações | Observação |
|---|---|---|
| `ads` | 7.163 | antes: ~790 por anúncio no total |
| `ad_groups` | 881 | |
| `campaigns` | 422 | |
| `metrics_breakdown_daily` | 2.098 (+460 novas) | a auditoria de 08/11 dizia que regravava tudo; hoje não |
| `period_reach` | 22.642 | mudanças reais do alcance de cada período |

4. **Duração das rodadas** (últimas 3 h): 5–30 s por conta, todas com sucesso. O tempo é quase todo espera pela API do Meta, não gravação no banco. As rodadas que travavam são tratadas pelo limite de tempo da R3 (vale depois que as funções forem republicadas).

## DECISÃO
Nada a otimizar nas gravações. Mexer em `ingest_metrics_daily` (a função que grava as métricas de todas as contas) traria risco sem ganho: ela já faz o que deveria. Fecho a R5 sem alteração.

## OBSERVAÇÃO PARA O FUTURO
Linhas "mortas" (espaço a reaproveitar) em `metrics_breakdown_daily` (9%), `period_reach` (11%) e `ads` (7,6%): normal; o autovacuum do banco limpa sozinho.

## STATUS
Concluído — medido, sem mudança. Nenhum commit de código.
