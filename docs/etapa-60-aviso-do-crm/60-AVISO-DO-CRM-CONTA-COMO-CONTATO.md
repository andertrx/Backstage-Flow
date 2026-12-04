# Etapa 60 — O aviso do CRM passa a contar como contato (04/12/2026)

Pedido do Ander: os avisos/relatórios que o CRM manda no WhatsApp dos clientes, que antes **não** contavam, passam a valer como contato, mas identificados como enviados pelo CRM Backstage Flow.

## O que mudou
- Um novo lado no "Último contato": **"aviso do CRM"** (junto com você/nome, time e cliente). Aparece no Dashboard, na ficha do cliente e na aba Relacionamento, por exemplo "ontem · aviso do CRM".
- Ele **conta para a cor** (verde até 2 dias, amarelo 3–4, vermelho 5+) e para o aviso de cliente vermelho. Em empate com mensagem real, vale a real.
- **Ponto de partida:** os envios do CRM já feitos (123 automáticos e 21 manuais até 01/12/2026, status "enviado") entram na data do último aviso de cada cliente. Dado real do banco, nada estimado. Só pode deixar um cliente mais verde, nunca mais vermelho.
- Daqui para frente: toda mensagem nossa que sai junto (3 min) com um envio do CRM no grupo vira "aviso do CRM"; mensagem nossa fora disso continua sendo "você" (com o nome do principal).

## Privacidade
Igual às outras: só a **data** do aviso do CRM, nunca o texto.

## Banco
Migração `20261204170000_aviso_do_crm_conta_como_contato.sql`: coluna `ultima_crm_em` em `wa_grupo_contato` (guardada enquanto existir o vínculo do grupo), atualização das funções `wa_grupo_contato_registrar`, `grupo_contato_lista` e `contato_vermelho_avisar`. Nenhuma tabela nova.

## Testes
- Banco (migração aplicada em 04/12/2026): `supabase/tests/t60_aviso_do_crm_conta.sql` — **4 verificações OK**, desfeito no final (mensagem junto com envio do CRM vira "crm"; mensagem nossa fora disso continua "voce"; a lista traz a data; cliente só com aviso do CRM antigo avisa vermelho e, com aviso recente, fica em dia).
- Na primeira rodada o teste falhou por causa do próprio teste: o aviso nunca notifica a pessoa logada, e o teste deixava o administrador "logado". Corrigido (o agendador real roda sem ninguém logado). A função não mudou.
- Dados reais depois da migração: 25 grupos de clientes ficaram com a data do último aviso do CRM (de 30/11 a 01/12/2026); em 8 deles o aviso do CRM é a informação mais nova.
- Unitários (shared 372, web 223), tipos, lint, segredos e testes de navegador (último contato, Relacionamento, Dashboard): passam. Alertas de segurança do Supabase: nenhum novo desta etapa.
- Não testado: um aviso do CRM real chegando pelo WhatsApp já sendo marcado como "aviso do CRM" (só quando o próximo envio sair).
