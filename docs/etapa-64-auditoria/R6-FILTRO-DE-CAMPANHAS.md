# Etapa 64 — R6: Filtro de campanhas do Dashboard (06/12/2026)

**Resultado: achado A11 era um erro de leitura meu; nenhuma alteração feita.**

## O que eu tinha dito
Que o filtro do Dashboard cortava em 500 campanhas e que, com 1.499 campanhas no total, as que vinham depois da 500ª sumiriam da lista.

## O que a conferência mostrou
- `useFilterCampaigns` só carrega a lista **depois de escolher um cliente ou uma conta** (`enabled: Boolean(clientId || accountId)`). Sem escolha, a tela mostra "Escolha um cliente ou conta".
- O limite de 500 vale **por cliente/conta**. Medido no banco: maior cliente = **227** campanhas; maior conta = **227**; nenhum cliente acima de 400.
- Logo, ninguém é cortado hoje. O 1.499 era o total de todos os clientes somados, que nunca é listado de uma vez.

## Decisão
O Ander escolheu a opção A (trocar por busca) com base no meu achado errado. Ao conferir, avisei e **não mexi na tela**. A busca não traria ganho hoje.

## Quando reavaliar
Se algum cliente passar de ~400 campanhas (hoje: 227). Então vale a busca ou um aviso "mostrando 500 de N".

## Lição para as próximas etapas
Conferir o efeito real no uso (quem vê o quê, depois de qual escolha) antes de classificar um achado, e não só comparar números isolados.

## STATUS
Encerrada sem mudança (documentação).
