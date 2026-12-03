# Etapa 58 — Número principal e nome de quem mandou (03/12/2026)

Pedido do Ander: cadastrar o número principal dele e os números do pessoal da agência, cada um com o nome, para o "Último contato" dizer quem mandou a mensagem. O que não estiver na lista é o cliente.

## O que mudou
- Em **Configurações → Integrações → Números da equipe**: caixa "É o meu número principal" ao cadastrar, selo "número principal" na lista e botão "Tornar principal" (só um por vez).
- No quadro (Dashboard, ficha do cliente e aba Relacionamento) aparece o nome: "ontem · Ander" (principal) e "hoje · Ana (time)" (equipe). Sem nome cadastrado, continua "você" / "time da agência". Cliente é sempre quem não está na lista.
- A mensagem do número conectado ao WhatsApp (o seu 6623) conta como do principal. Se o principal falar de outro aparelho com o número cadastrado, também.
- As mensagens já registradas antes desta etapa não têm o nome (ficam como "você" / "time da agência"); o nome vale a partir das novas.

## Privacidade (extensão da regra da Etapa 56)
Para grupos de clientes continua sem guardar texto, nome ou telefone de quem não é da agência. Agora guarda, só para quem da agência mandou, a ligação com o cadastro da equipe (o nome vem do cadastro; o telefone inteiro nunca é guardado, só os 8 últimos dígitos, como antes).

## Banco
Migração `20261204120000_equipe_principal_e_nome.sql` (aplicada): coluna `principal` em `wa_equipe_numeros` (um ativo por vez), colunas `ultima_voce_por` e `ultima_time_por` em `wa_grupo_contato` (ligação com o cadastro, guardada enquanto existir o vínculo do grupo; se o número da equipe for apagado, vira vazio), funções `wa_grupo_contato_registrar`, `grupo_contato_lista`, `wa_equipe_numero_salvar` (agora com principal) e `wa_equipe_numero_principal`. Nenhuma tabela nova.

## Testes
- Banco: `supabase/tests/t58_equipe_principal_e_nome.sql` — 6 verificações OK, desfeito no final.
- Unitários (shared 364, web 223), tipos, lint, segredos: passam. Navegador: `ultimo-contato`, `relacionamento`, `dashboard`: passam.
- Não testado: mensagem real de grupo chegando com o nome; o cadastro do principal no site real.
