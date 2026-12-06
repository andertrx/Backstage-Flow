# Etapa 64 — R4: Telas lentas (06/12/2026)

**MÓDULO ANALISADO:** funções do banco das telas Resultados, Meta Ads (estrutura) e Dashboard/Contas (saldo) — achados A4, A5 e A6.

## SITUAÇÃO ANTERIOR (medida hoje, não só a média histórica)
| Função | Média histórica (desde 25/08) | **Medido hoje, como administrador** |
|---|---|---|
| `ri_results` (Resultados) | 2,3 s | **0,67–0,86 s** por nível + `ri_daily` 0,63 s |
| `platform_structure` (estrutura do Meta) | 1,0 s | **34 ms** |
| `account_balances` (saldo) | 0,74 s | **82–118 ms** |

As médias altas da estrutura e do saldo eram do acumulado antigo (época das milhões de regravações de anúncios e de disputa com a sincronização, já resolvidas). **Hoje essas duas estão rápidas — não mexi nelas.** A tela Resultados continuava lenta de verdade.

## CAUSA (Resultados)
`private.ri_rows` (liga as linhas da planilha às campanhas/conjuntos/anúncios) é usada por `ri_results`, `ri_daily`, `ri_records` e `ri_quality` e respondia por ~80–100% do tempo. Dois motivos, vistos no plano de execução do banco:
1. Para cada linha da planilha, percorria a lista inteira de nomes de conjuntos e anúncios (≈5.500 × 2.000 comparações).
2. Recalculava a normalização dos nomes a cada etapa da consulta (30–40 ms por etapa).

## ALTERAÇÕES REALIZADAS
| Item | Mudança |
|---|---|
| Migração `20261206120000_r4_ri_rows_mais_rapida.sql` (aplicada) | Mesma regra: busca por nome direta (hash) e nomes calculados uma vez por linha (`MATERIALIZED`). A versão anterior foi **guardada** como `private.ri_rows_antes_2026_12_06`. Mesma permissão (só o dono do banco). |
| `supabase/rollback/voltar_r4_ri_rows_2026_12_06.sql` | Volta a versão anterior. |
| `supabase/tests/t64_r4_ri_rows.sql` | Compara nova × anterior linha por linha. |

Premissa conferida antes: conjuntos e anúncios sempre têm campanha/conjunto preenchidos (colunas obrigatórias), por isso "só nome", "nome + campanha" e "nome + conjunto" são exatamente os agrupamentos da versão anterior.

## TESTES
- **Antes de aplicar** (transação desfeita, banco real): versão nova × atual, **todas as linhas dos 4 clientes com planilha: 0 diferenças**.
- **Depois de aplicar:** nova × anterior guardada: **0 diferenças**; permissão igual (`postgres` só).

## PERFORMANCE (banco real)
| | Antes | Depois |
|---|---|---|
| `ri_rows` — 5.527 linhas | 636 ms | **198 ms** |
| `ri_rows` — 3.504 linhas | 453 ms | **185 ms** |
| `ri_rows` — 3.334 linhas | 183 ms | **122 ms** |
| `ri_rows` — 1.060 linhas | 539 ms | **59 ms** |
| Resultados por campanha (90 dias, maior cliente) | 770 ms | **250 ms** |
| Resultados por conjunto | 863 ms | **290 ms** |
| Resultados por anúncio | 671 ms | **216 ms** |
| Resultados diário | 626 ms | **198 ms** |

## COMPATIBILIDADE
Mesmo resultado, mesmas colunas, mesma permissão. As 4 funções que usam `ri_rows` encontram a nova pelo nome na hora (são plpgsql) — conferido. Site e funções do servidor sem mudança.

## RISCOS PENDENTES
- As estatísticas acumuladas do banco (desde 25/08) misturam o passado ruim com o presente. Sugestão: zerar as estatísticas de consultas (não apaga dado nenhum) para medir daqui pra frente — só com a sua aprovação.
- `private.ri_rows_antes_2026_12_06` fica guardada; pode ser removida depois de um tempo de uso sem problemas (com sua decisão).

## ROLLBACK
Rodar `supabase/rollback/voltar_r4_ri_rows_2026_12_06.sql`.

## STATUS
Concluído (banco). Estrutura do Meta e saldo: medidos e já rápidos — sem mudança.
