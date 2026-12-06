# Etapa 64 — R2: Segurança rápida (06/12/2026)

**MÓDULO ANALISADO:** permissões do banco no Monitoramento, sincronização simultânea, proteção do login (achados A3, A7 e A15).

## SITUAÇÃO ANTERIOR
- As 10 tabelas do Monitoramento tinham permissões antigas para não logados e logados (`SELECT`, `TRUNCATE`, `TRIGGER`, `REFERENCES`). Não exploráveis pelo site (RLS + API sem "esvaziar tabela"), mas portas desnecessárias.
- Função de teste esquecida `private.monitor_probe_tmp`, liberada até para não logados.
- Auditoria apontou "mesma conta sincronizando duas vezes ao mesmo tempo" (20 casos em 14 dias).
- Proteção contra senha vazada desligada; 2 etapas não usadas.

## ALTERAÇÕES REALIZADAS
| Item | O que foi feito |
|---|---|
| Migração `20261206090000_r2_permissoes_monitoramento.sql` (**aplicada** com a sua aprovação) | Não logados: perdem todas as permissões nas 10 tabelas. Logados: perdem `TRUNCATE`, `TRIGGER`, `REFERENCES` (a leitura fica, barrada pelo RLS). Função de teste removida. Nenhum dado apagado. |
| `supabase/rollback/voltar_r2_permissoes_monitoramento_2026_12_06.sql` | Reversão completa (devolve as permissões e a função). |
| `supabase/tests/t64_r2_permissoes_monitoramento.sql` | Teste SQL (5 verificações). |

## SINCRONIZAÇÃO "EM DOBRO" — ALARME FALSO (investigado, sem mudança)
Nos 20 casos, a 1ª rodada **já tinha morrido** (a função foi encerrada no meio, sem marcar o fim). Ela ficou "executando"; a trava de 15 min (`sync_claim_due`) venceu, a rodada seguinte começou corretamente (~15–20 min depois, e terminou em 1–2 min) e, aos 30 min, a limpeza automática marcou a morta como "interrompida" (por isso a duração dela aparece como ~34 min). Ou seja: **nunca houve duas rodadas trabalhando ao mesmo tempo**; a trava funciona. A causa real — rodadas que morrem — está ligada à falta de limite de tempo nas chamadas ao Meta e entra na **R3**. Criar outra trava seria mudança sem ganho.

## PROTEÇÃO DO LOGIN (depende do Ander)
- **Senha vazada:** recurso só dos planos pagos do Supabase; o projeto está no **plano gratuito** (confirmado pelo Ander em 06/12). Fica indisponível. **Não ligar o Captcha** (o login do CRM não tem captcha: bloquearia todos).
- **2 etapas para o administrador:** é gratuito no Supabase e vira a principal proteção extra possível; precisa de uma tela nova em "Minha conta". Só com o seu pedido.

## TESTES
- Teste SQL no banco real: **5 de 5 OK** — 0 permissões de não logados, 0 permissões extras dos logados, 10 leituras mantidas, função de teste removida, resumo e notificações do Monitoramento respondendo para o administrador.
- Avisos de segurança do Supabase depois da mudança: nada novo (só os aceitos e o da senha vazada, que depende do painel).
- Site e funções: sem mudança de código nesta etapa; a verificação automática do GitHub roda no envio.

## COMPATIBILIDADE
Site, funções e MCP usam o Monitoramento só por funções do banco — conferido no código (0 leituras diretas das 10 tabelas). As tarefas automáticas do Monitoramento rodam como dono do banco (não afetadas).

## PERFORMANCE
Não se aplica.

## RISCOS PENDENTES
- Proteção contra senha vazada indisponível (plano gratuito); conta de administrador protegida só pela senha até decidir sobre as 2 etapas.
- Rodadas de sincronização que morrem no meio (tratar na R3).

## ROLLBACK
Rodar `supabase/rollback/voltar_r2_permissoes_monitoramento_2026_12_06.sql`.

## STATUS
Concluído (banco). Senha vazada indisponível no plano gratuito; 2 etapas para o admin aguardam sua decisão.
