# Etapa 61 — Registrar à mão um contato por fora do WhatsApp (04/12/2026)

Pedido do Ander: ligações e outros contatos feitos fora do WhatsApp não aparecem no Relacionamento; ele quer adicionar manualmente.

## O que mudou
- Na aba **Relacionamento**: botão **"Registrar contato por fora"** no topo e um ícone de telefone em cada cliente (gráfico e tabela).
- A janela pede: cliente, tipo (Ligação, Reunião, Presencial, E-mail, Outro), quando (data e hora de Brasília, já vem preenchido com agora) e observação opcional (até 200 letras).
- O contato **conta para a cor** e aparece identificado: "hoje · ligação", "ontem · reunião". Conta também para o aviso de cliente vermelho.
- A janela lista os últimos contatos registrados do cliente, com **"Desfazer"**: arquiva (continua no histórico) e deixa de contar.
- Quem registra: administrador, gestor e o Account Manager do cliente (os mesmos que veem o Relacionamento). Só dá para registrar contatos dos últimos 90 dias e nunca no futuro.
- Corrigido junto: na vista de tabela, no celular, a página rolava para o lado (desde a Etapa 57; agora há teste para isso).

## Limite conhecido
O Relacionamento lista os clientes que têm grupo de WhatsApp ligado. Cliente sem grupo ligado não aparece lá e, por isso, ainda não dá para registrar contato dele por essa tela.

## Tabela nova
- **`cliente_contatos_externos`** — histórico dos contatos por fora. Campos: id, cliente (liga com `clients`), tipo, ocorreu_em, observacao (até 200 letras), criado_por e arquivado_por (ligam com o usuário), created_at, arquivado_em. Índices: cliente + data (só os não arquivados), criado_por e arquivado_por. **Guardada enquanto o cliente existir; nada é apagado**, só arquivado. Sem acesso direto: tudo passa por funções que conferem a permissão no banco.
- A **observação não vai para a auditoria nem para log**; a auditoria guarda só o cliente e o tipo.

## Banco
Migração `20261204190000_contato_por_fora.sql` (aplicada): a tabela acima, funções `contato_externo_salvar`, `contato_externo_arquivar`, `contato_externo_lista`, e atualização de `grupo_contato_lista` (traz data e tipo do contato por fora mais recente) e `contato_vermelho_avisar`.

## Testes
- Unitários (shared e web), tipos, lint, segredos e navegador (`contato-por-fora.mjs` novo, mais Relacionamento, último contato e Dashboard): passam. O teste novo cobre registrar pela linha e pelo topo, vermelho virar verde com "ligação", "Desfazer", data futura recusada, tabela, celular e Account Manager só no cliente dele.
- Teste SQL `supabase/tests/t61_contato_por_fora.sql`: **5 verificações OK**, desfeito no final (registrar e listar; validações de tipo, futuro, 90 dias e observação grande; quem não pode ver o cliente não registra, não lê e não arquiva; "Desfazer" arquiva e continua no histórico; aviso de vermelho considera o contato por fora).
- Alerta de segurança do Supabase: o único novo é "RLS ligado sem política" na tabela nova (esperado: só as funções acessam).
