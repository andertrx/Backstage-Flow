# Etapa 59 — Saldos acabando e pop-up de cobrança (04/12/2026)

Pedido do Ander: um painel no topo do Dashboard com os clientes cujo saldo está acabando (os que precisam ser cobrados) e um pop-up que apareça pelo menos 2 vezes por dia até o pagamento cair, com horários configuráveis.

## O que mudou
- **Painel "Saldos acabando"** no topo do Dashboard: lista só as contas sem saldo ou cujo saldo dura até N dias (padrão 2), da mais urgente para a menos. Cada linha: cliente, plataforma, conta, quanto sobra e a etiqueta ("Sem saldo", "Acaba hoje", "Acaba em 1 dia"). Em dia: o painel diz "Nenhum saldo acabando".
- **Pop-up "hora de cobrar"**: aparece a cada horário configurado (padrão 09:00 e 15:00, Brasília) enquanto houver conta acabando que a pessoa ainda não viu depois daquele horário. O botão "Entendi, vou cobrar" silencia até o próximo horário. Quando o pagamento cai e o saldo sobe, a conta sai da lista sozinha e o pop-up para.
- **Configurar aviso** (administrador e gestor): ligar/desligar o pop-up, quantos dias de antecedência (1 a 30) e de 1 a 6 horários.
- Quem vê: todos que já veem o Dashboard, cada um com as contas que já podia ver no saldo (Account Manager só os clientes dele). O "já vi" é de cada pessoa.

## Regras
- A previsão é a de sempre: disponível ÷ gasto médio de ontem e anteontem. Sem saldo informado pela plataforma ou sem gasto: sem previsão, a conta não entra (nada é inventado).
- Conta paga no cartão (sem dinheiro na conta) e conta desativada não entram. Cada moeda aparece na sua, sem somar R$ com US$.
- Dado com mais de 24 h aparece com "dado antigo".

## Tabelas novas
- **`saldo_aviso_config`** — a regra do aviso, uma linha para a agência toda. Campos: ligado, dias_antes (1–30), horarios (1–6, "HH:MM"), atualizado_por (liga com o usuário), atualizado_em. Índice na ligação com o usuário. Guardada para sempre (só se altera; a mudança fica na auditoria).
- **`saldo_aviso_visto`** — quando cada pessoa viu o pop-up de cada conta. Campos: user_id (liga com o usuário), ad_account_id (liga com a conta de anúncio), visto_em; uma linha por pessoa e conta, atualizada no lugar. Índice na conta. Some junto com a pessoa ou com a conta.
- As duas têm RLS ligado e nenhum acesso direto: tudo passa por funções (`saldo_aviso_config`, `saldo_aviso_salvar`, `saldo_aviso_visto_lista`, `saldo_aviso_visto_marcar`) que conferem a permissão no banco. Por isso o Supabase mostra "RLS ligado sem política" nelas (esperado, igual a outras tabelas internas).

## Testes
- Banco: `supabase/tests/t59_saldo_aviso.sql` — 6 verificações OK, desfeito no final. Não havia gestor ativo no banco: o administrador fez o papel (a regra é a mesma).
- Unitários (shared 371, web 223), Deno (309), tipos, lint e segredos: passam. Navegador: `saldos-acabando.mjs` (novo) e dashboard, balance, balance-pix, alerts, health, executive, ultimo-contato, relacionamento: passam.
- Não testado: o pop-up no horário real em produção (o teste usa o horário 00:00, que já passou); o painel com os saldos reais das contas.

## Arquivos
`packages/shared/src/balance/aviso.ts` (+ teste), `apps/web/src/features/balance/SaldosAcabando.tsx` e `avisoApi.ts`, `DashboardPage.tsx`, simulador, `apps/web/e2e/saldos-acabando.mjs`, migração `20261204150000_saldo_aviso.sql`.

Imagens: `59-painel.png`, `59-popup.png`, `59-celular.png`.
