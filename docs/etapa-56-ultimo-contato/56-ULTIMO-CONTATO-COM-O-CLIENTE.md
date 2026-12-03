# Etapa 56 — Último contato com o cliente (grupos do WhatsApp)

**Data:** 03/12/2026 · **Pedido do Ander:** ver no Dashboard há quanto tempo não falamos com cada cliente, pelos grupos de WhatsApp.

**Decisões do Ander:**
- Só os grupos ligados a clientes (hoje 26). Grupo ligado depois entra sozinho.
- Relatórios automáticos não contam.
- "Você" é o seu número.
- Números da equipe cadastrados contam como contato e aparecem como "time da agência".
- Cores: até 2 dias verde, 3 ou 4 dias amarelo, 5 dias ou mais vermelho.

## O que você ganhou
- **Dashboard → quadro "Último contato com o cliente"**:
  - cada cliente com a bolinha de cor e o texto ("há 7 dias · cliente", "hoje · time da agência", "ontem · você");
  - vermelhos no topo e um resumo por cor;
  - mostra 8 clientes, e "Ver todos" abre o resto;
  - respeita o cliente escolhido no filtro.
- **Ficha do cliente:** a mesma informação, em uma linha.
- **Configurações → Integrações → Comunicação → "Números da equipe (último contato)":** o administrador cadastra quem da agência fala nos grupos.

![Dashboard](56-dashboard.png)
![Celular](56-celular.png)

## Como funciona
- O plano era consultar os grupos às 8h e às 16h. Não deu: o servidor de WhatsApp **não guarda mensagens** (a verificação achou 0 mensagens, mesmo sem filtro).
- No lugar disso, o número da agência passou a **avisar o CRM na hora**, a cada mensagem. Antes esses avisos iam para uma conexão excluída (Excalibur) e eram jogados fora.
- A função `wa-grupos-contato` recebe cada aviso e:
  - **só olha mensagens de grupos ligados a clientes**. Conversa particular e outros grupos são descartados na hora;
  - **guarda só a data e o lado** (você, time ou cliente). Nunca o texto, o nome ou o telefone, e nada vai para log;
  - **não conta relatório automático**: mensagem sua que saiu até 3 minutos de um envio da fila (`wa_disparos`) daquele grupo;
  - **não conta** reação, aviso técnico ("fulano entrou").
- As cores são calculadas na hora em que você abre a tela, em dias de calendário de Brasília (ontem = 1 dia).
- A troca do destino dos avisos **não mexeu na conexão**: o WhatsApp da agência continuou conectado.

## Limites (honestos)
- **Começou a contar em 03/12/2026, 13h07.** Antes disso não há como saber, porque o servidor não guarda nada.
  - O servidor mandou junto algumas mensagens de 02/12.
  - Quem ainda não teve mensagem aparece cinza: "sem mensagem desde dd/mm".
- **Time da agência:** às vezes o WhatsApp esconde o telefone de quem escreve no grupo e manda só um código interno.
  - Nesses casos a mensagem do time conta como "cliente". A cor continua certa, porque é contato do mesmo jeito; só o rótulo fica errado.
  - Mensagens do seu número são sempre reconhecidas.
- O Account Manager com papel "Equipe" não abre o Dashboard. O banco já deixa ele ver os clientes dele, mas hoje não há tela para isso nesse papel.

## Tabelas novas
**`wa_grupo_contato`**
- **Para quê:** a última mensagem de cada lado em cada grupo de cliente.
- **Campos:** cliente, grupo, última sua, última do time, última do cliente, atualizado em.
- **Ligações:** cliente (`clients`).
- **Chave:** (cliente, grupo).
- **Proteção:** só lê quem pode ver o cliente (administrador, gestor, AM do cliente); só o servidor grava.
- **Guardada:** enquanto o grupo estiver ligado. É uma linha por grupo, sem texto e sem histórico.

**`wa_equipe_numeros`**
- **Para quê:** os números da equipe da agência.
- **Campos:** nome, **só os 8 últimos dígitos** (o número inteiro não é guardado), quem cadastrou, quando, arquivado em.
- **Ligações:** usuário que cadastrou.
- **Índices:** número ativo único; quem cadastrou.
- **Proteção:** administrador e gestor leem; só o administrador cadastra ou tira (arquiva, não apaga).
- **Guardada:** sem prazo. Tirar um número arquiva.
- Cadastrar e tirar ficam no histórico de auditoria.

## Banco e servidor
- Migração: `supabase/migrations/20261203170000_ultimo_contato_grupos.sql`.
- Funções:
  - `grupo_contato_lista()`: a tela;
  - `wa_equipe_numero_salvar` e `wa_equipe_numero_arquivar`: administrador;
  - `wa_grupo_contato_registrar`, `wa_grupo_contato_chave_ok` e `wa_grupo_contato_chave`: só o servidor.
- A chave dos avisos fica no cofre (`wa_grupos_webhook_key`).
- `private.app_settings`: `grupo_contato_desde` (início da contagem).
- Função `wa-grupos-contato`:
  - `situacao`: para onde o número da agência manda os avisos;
  - `ligar`: troca o destino.

## Testes
- **Banco** (`supabase/tests/t56_ultimo_contato.sql`): 7 verificações OK.
  - Cobre: os três lados, mais antiga não apaga a nova, grupo fora não grava, relatório automático não conta, datas fora do prazo, quem vê a lista, números da equipe e proteção do servidor.
  - O caso "gestor não cadastra" foi pulado porque não há gestor ativo no banco.
- **Servidor** (`wa-grupos-contato/logic_test.ts`): 8 testes. Só grupo, sem texto, particular descartado, formatos do servidor, lado, relatório automático.
- **Regras da tela** (`packages/shared/.../ultimoContato.test.ts`): 4 testes. Dias em Brasília, escala de cores, lado mais recente, ordem.
- **Navegador (simulado)** (`e2e/ultimo-contato.mjs`):
  - quadro, ordem, textos, resumo, ficha do cliente;
  - números da equipe (só os 8 dígitos, repetido recusado);
  - celular sem rolagem para o lado;
  - visualizador não vê.
- **Real (03/12):** depois da troca, 34 avisos chegaram e 3 grupos já têm o último contato gravado. O WhatsApp continuou conectado.

## Atualização 03/12 (tarde) — data informada à mão
- O servidor de WhatsApp não guarda o passado dos grupos (nem mensagens, nem a lista de conversas). Por isso, para os primeiros dias, o Ander manda a lista com a data do último contato de cada cliente e o CRM grava como **"informado à mão"** (coluna `wa_grupo_contato.ultima_manual_em`).
- Quando chega uma mensagem real mais nova, ela passa por cima sozinha e o quadro volta ao automático. Em empate de datas, vale a mensagem real.
- Na tela aparece como "há 4 dias · informado à mão". Não há campo de digitação: os dados são gravados por mim, a partir da lista enviada.
- Migração: `supabase/migrations/20261203190000_ultimo_contato_informado_a_mao.sql`. Sem tabela nova.
- Conferido de novo: o WhatsApp da **Prata e Pérola** continua conectado e recebeu 10 mensagens depois da troca do aviso do número da agência (6623).

## Datas informadas à mão (03/12/2026)
- O Ander mandou o "há quantos dias" do último contato de 23 clientes. Cada data foi gravada como 03/12 menos N dias, ao meio-dia de Brasília.
- Ficaram fora da lista Acollar, Ballon Kids e Batista Lima / Forrozão, que já tinham dado automático de 02/12.
- "1 mês" foi gravado como 30 dias. O "In use" foi informado como 10 dias, mas o automático já tinha uma mensagem real de 02/12 (sem relatório automático por perto), e vale a mais recente.
- Resultado no quadro: 6 vermelhos, 2 amarelos, 18 verdes e nenhum cinza.
