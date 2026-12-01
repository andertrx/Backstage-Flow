# Revisão da mudança enviada pelo computador (branch `feat/audit-fixes`, commit bb23991) — 01/12/2026

O Ander pediu: "confira essas alterações, se for de boa pode subir". A PR #1 foi fechada a pedido dele; a branch continua guardada.
Cada item foi conferido contra o banco real e contra a função publicada (`wa-inbound` v7).

| Item | Resultado | Por quê |
|---|---|---|
| Tirar a tarefa diária `wa-messages-purge` | **Aplicado** | Desde a T5.7 as conversas ficam sem prazo: 0 de 864 mensagens têm prazo e a limpeza nunca apagou nada. Migração `20261201090000_remover_cron_limpeza_mensagens_wa.sql`. |
| `contacts_from_lead` com `on conflict (lead_id)` | **Não aplicado** | O "on conflict do nothing" atual é válido no PostgreSQL. A troca quebraria a criação de contatos: o índice único de `lead_id` é parcial (`where lead_id is not null`) e o Postgres não o reconhece sem esse filtro; além disso, um telefone repetido passaria a dar erro em vez de ser ignorado. |
| Incluir `sistema` nas origens do contato | **Não precisa** | O banco já aceita `sistema`. |
| Índices no tracking | **Não aplicado** | `tracking_events` é dividida por mês, e o Postgres não aceita "create index concurrently" nesse tipo de tabela (a migração falharia). Sem sinal de lentidão hoje; dá para refazer se aparecer. |
| `on delete restrict` em todas as ligações do tracking | **Não precisa** | Conferido: as ligações já são restritivas (o CRM nunca apaga cliente de vez). A migração só regravaria tudo, travando tabelas grandes. |
| Lista de eventos do CAPI descartados | **Não aplicado** | A tabela `tracking_capi_dead_letters` não existe e a migração não a cria: o envio de eventos para o Meta passaria a falhar. |
| WhatsApp: não guardar as mensagens enviadas pela equipe | **Não aplicado** | Mudaria a caixa de conversas: 581 das 864 mensagens guardadas são da equipe. A mensagem do commit fala de outra coisa (frases), não disso. |

Nada da branch foi publicado antes desta revisão (conferido: migrações não aplicadas e `wa-inbound` publicada sem a mudança).
