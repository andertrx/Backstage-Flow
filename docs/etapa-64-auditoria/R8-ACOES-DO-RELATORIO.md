# R8 — "Ações por tipo" do Relatório do cliente (Etapa 64)

**Estado (06/12/2026):** migration **aplicada no banco** e tela **publicada**. A **função de sincronização (`sync`) ainda NÃO foi publicada**: o código no ar é um arquivo único minificado de 65 KB, e copiá-lo à mão para o Supabase arrisca um erro que derrubaria a sincronização de todas as contas. Falta o segredo `SUPABASE_ACCESS_TOKEN` no GitHub para o botão "Publicar função do Supabase". Enquanto isso, o `raw_actions` continua sem ser gravado e os relatórios mostram o aviso de detalhe indisponível.

## O problema encontrado (06/12/2026)
- Na otimização de espaço da auditoria (item B) a sincronização parou de gravar o `raw_actions` (detalhe das ações por tipo). O último dia com o campo é **01/11/2026**.
- O **Relatório do cliente** e o portal leem esse campo (`client_report_accounts`, `client_report_campaigns`, `client_report_daily`). Dois clientes usam uma ação como "resultado principal" (um deles `landing_page_view`): em períodos depois de 01/11 o resultado e o custo por resultado apareciam "—".
- Em períodos que cruzavam os dias sem o campo, a tabela "Ações" mostrava a soma só dos dias que tinham detalhe, como se fosse o total.

## O que muda
1. **Sincronização** (`supabase/functions/_shared/sync/store.ts`): volta a gravar `raw_actions` só nos níveis **conta** e **campanha** (os únicos que o relatório lê). Custo estimado: ~3 MB/mês (antes ~12 MB/mês, com anúncio e grupo).
2. **Banco** (`supabase/migrations/20261206150000_r8_acoes_so_com_cobertura.sql`): `client_report_accounts` e `client_report_campaigns` só devolvem `actions` quando o detalhe existe em pelo menos **90% dos dias com entrega** (impressões > 0). Senão devolvem `null`. Contas ganham `actions_days` e `delivery_days`. Nada é apagado; gasto, leads e demais métricas não mudam.
3. **Tela** (`AccountReport.tsx`): quando o detalhe não cobre o período, a tabela "Ações" some e aparece "Detalhe das ações por tipo indisponível neste período: guardado em X de Y dias com entrega." Só para contas do Meta.

## Por que 90% e não 100%
Há dias com entrega em que o Meta não devolve nenhuma ação (ex.: 29/10/2026, campanha com 185 impressões). Exigir 100% esconderia períodos corretos.

## Dados já perdidos (02/11/2026 em diante)
Só voltam puxando de novo da API do Meta (dado real). Depende de publicar a função de sincronização e rodar o preenchimento do histórico; até lá o aviso aparece.

## Testes
- `supabase/tests/t64_r8_acoes_cobertura.sql`: 6 verificações OK (completo, parcial, tolerância de 90%, sem entrega, período misto, campanhas). Rodado com a migration na mesma transação, desfeita.
- `apps/web/e2e/client-report.mjs`: novo bloco do aviso. Também passaram `client-portal`, `client-breakdowns` e `client-email`.
- Não rodados contra as funções novas: `etapa19_1_client_report.sql` e `etapa19_2_client_portal.sql` (os dados deles têm detalhe em todos os dias com entrega, então a regra não os afeta).

## Rollback
`supabase/rollback/voltar_r8_acoes_cobertura_2026_12_06.sql` devolve as duas funções ao que estavam. Para a gravação, basta voltar `store.ts` e publicar a função de sincronização.
