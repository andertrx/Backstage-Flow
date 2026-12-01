# Limpeza dos registros técnicos (01/12/2026)

**Pedido do Ander:** espaço no banco ("pode", depois da proposta de 30/11).

## O que mudou
- A limpeza diária (`private.maintenance_cleanup`, todo dia às 06:20 UTC) passa a guardar o **registro das sincronizações** (`sync_runs`) por **30 dias** (antes: 90). As cargas de histórico (`trigger = 'historico'`) continuam 90 dias.
- O resto da limpeza diária ficou igual: registro do agendador por 7 dias, leituras de entrega, fila e registro do Meta por 90 dias.
- Migração: `20261201100000_limpeza_sync_runs_30_dias.sql`.

## Executado agora
- Limpeza rodada uma vez: 23.934 registros de sincronização antigos e 3.911 registros do agendador apagados (ficou anotado em `audit_logs`, ação `maintenance.cleanup`).
- `vacuum full` em `sync_runs` (25 MB → 9 MB) e em `cron.job_run_details` (8,7 MB → 5,2 MB), para devolver o espaço ao disco.
- **Banco: 386 MB → 367 MB.**

## O que NÃO foi tocado
Métricas, histórico de clientes, saldo, campanhas, alertas, tracking e conversas. Só registro técnico de execução.

## Onde está o resto do espaço
Métricas por público e posicionamento (53 MB), anúncios (35 MB) e o histórico diário por mês (15 a 26 MB cada). São dados de cliente: só com decisão do Ander.
