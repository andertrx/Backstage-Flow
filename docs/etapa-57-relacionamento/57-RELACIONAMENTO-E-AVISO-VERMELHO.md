# Etapa 57 — Aba Relacionamento e aviso de cliente vermelho (03/12/2026)

Pedido do Ander: um gráfico bonito do "Último contato", uma aba própria no menu e uma notificação quando o cliente fica vermelho.

## O que mudou
- **Nova aba "Relacionamento"** (Operações, logo depois de "Painel operacional"; endereço `/relacionamento`). O nome é fácil de trocar.
- **Saúde da carteira:** barra única dividida por cor, com 4 cartões (Sem contato, Atenção, Em dia, Sem informação) que também funcionam como filtro.
- **Régua de dias:** uma linha por cliente, com a bolinha na posição dos dias sem contato (0 a 14+), faixas de fundo verde/amarela/vermelha, busca, e botão para trocar para **Tabela**. A cor sempre vem com ícone e texto, nunca só a cor.
- **Dashboard:** o quadro virou um resumo compacto (barra + os 5 clientes há mais tempo sem contato) com link "ver tudo".
- **Aviso de cliente vermelho:** quando um cliente passa de 5 dias sem mensagem, o admin, o gestor e o Account Manager dele recebem uma notificação (sino) com link para a aba. Verificação às 08:07 e 16:07 (Brasília). Um aviso por "episódio": só repete se o cliente voltar a falar e ficar vermelho de novo. Cliente sem nenhuma informação (cinza) não avisa.

## Regras
- Verde até 2 dias, amarelo 3–4, vermelho 5 ou mais (dias de calendário de Brasília). Relatórios automáticos não contam.
- Quem vê: admin, gestor e o Account Manager do cliente (dentro da Central de Operações). Nenhum texto, nome ou telefone é guardado.

## Tabelas novas
Nenhuma. Mudanças no banco: novo tipo de notificação `cliente.contato_vermelho`, endereço `/relacionamento` permitido nas notificações, função `private.contato_vermelho_avisar()` e o agendamento `contato-vermelho`. As notificações seguem a retenção que já existia.

## Testes
- Unitários (web 223, shared 363), Deno (309), tipos, lint e `check:secrets`: passam.
- Navegador: `relacionamento.mjs` (novo), `ultimo-contato`, `dashboard`, `menu-grupos`, `vendas-sugeridas`: passam.
- Banco: a função foi testada em transação desfeita (6 clientes vermelhos → 6 avisos, segunda rodada sem repetir, sem erros).
- **Não testado:** a chegada real do aviso no sino/push; a cópia do teste SQL em `supabase/tests/t57_aviso_cliente_vermelho.sql` não pôde ser reexecutada nesta sessão (a aprovação do Supabase não foi respondida).

## Arquivos principais
`apps/web/src/features/client-contact/RelacionamentoPage.tsx`, `contatoVisual.tsx`, `UltimoContato.tsx`, `packages/shared/src/operations/ultimoContato.ts`, migrações `20261204090000` e `20261204091000`, `apps/web/e2e/relacionamento.mjs`.

Imagens: `57-relacionamento.png`, `57-relacionamento-escuro.png`, `57-relacionamento-celular.png`.
