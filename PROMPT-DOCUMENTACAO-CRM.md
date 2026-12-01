# Prompt — Documentação profissional do CRM Backstage Flow

> Copie o bloco "PROMPT" abaixo e cole numa sessão nova do Claude Code, com a pasta do projeto aberta.

---

## PROMPT

Preciso de **documentação profissional e completa do CRM Backstage Flow** (`C:\Claude\Backstage-Flow`),
escrita para duas Plateias ao mesmo tempo:

1. **Ander (o dono, não é programador)** — precisa entender o que cada parte faz, o que muda para
   ele, e como conectar cada serviço externo sem se perder.
2. **Quem pegar o projeto depois** (dev, devops, agência) — precisa de referência técnica precisa
   de onde cada coisa está, o que faz, e como mexer sem quebrar.

### Regras do projeto que valem para esta tarefa

O `CLAUDE.md` da raiz é obrigatório de ler antes de começar. Em resumo:

- **Nunca inventar dados.** Se a informação não existe no código ou no banco, escrever
  "Informação não disponível" — nunca estimar.
- **Toda tabela nova precisa ser explicada:** nome, para quê, campos principais, ligações,
  índices e **por quanto tempo é guardada**.
- **Nada de segredo no texto.** Token, client secret, refresh token, service role e chave privada
  **nunca** aparecem na documentação — só o *nome* do segredo e *onde* ele é colado.
- **Fuso e moeda:** respeitar `America/Sao_Paulo`; nunca somar BRL com USD.
- **Nunca apagar histórico:** arquivar/cancelar em vez de apagar.
- **Escopo:** só documentar. **Não alterar código, migração ou banco** sem eu pedir.
- Ao final de cada bloco entregue, fechar com a frase: **"Aguardo o Pode avançar."**

### Como trabalhar

Trabalhe **por partes**, sem editar nada até eu mandar "pode fazer". Antes de escrever, pesquise
o código de verdade — a estrutura já existe e é boa:

- `docs/` — uma pasta por etapa, com `README.md`. É o padrão de documentação do projeto:
  siga o formato de `docs/etapa-03-meta-ads/README.md` (o "1. O que fizemos (explicado de forma
  simples)", o "2. Por que assim", tabelas do que o sistema busca na API oficial, etc.).
- `docs/claude/COMO-TRABALHAR.md` — passo a passo técnico (banco, testes, publicação, armadilhas).
- `docs/claude/ESTADO-ATUAL.md` — onde o projeto está hoje.
- `supabase/migrations/` — o banco. As tabelas estão em ~136 `create table`.
- `supabase/functions/` — ~33 Edge Functions (`sync`, `track`, `capi-sender`, `wa-inbound`,
  `wa-gateway`, `whatsapp-webhook`, `lead-webhook`, `sales-webhook`, `ad-accounts`,
  `tracking-destinations`, `google-agenda`, `sheets`, `mcp`, `monitor-email`, ...).
- `apps/web/src/features/` — a interface, uma pasta por área.
- `apps/web/src/features/integrations/` — a tela **Configurações → Integrações**, que é o ponto
  de partida natural para a parte de serviços externos.

### Parte 1 — Visão geral do produto (para o dono)

Comece entregando **isto primeiro**, e pare para eu validar:

1. **O que é o Backstage Flow em uma página** — o que o cliente compra, o que a agência entrega.
2. **Mapa das áreas do sistema**, na ordem real do menu lateral, explicando em uma frase cada uma:
   o que mostra, para quem serve, de onde vêm os dados.
3. **Glossário do domínio** — as palavras que só o negócio usa. Começar por `docs/DOMINIO.md` e
   completar com o que estiver no código. Ex.: conta de anúncio × cliente × campanha × conjunto ×
   anúncio × criativo; saldo × limite × orçamento; lead × contato × venda; container × destino;
   session × visitor × touchpoint × evento.
4. **O que é dado de verdade e o que é derivado** — tabela que responde "esse número veio de
   onde?" para as métricas principais. Crítico para a confiança do dono.

### Parte 2 — Como funciona cada módulo

Para **cada** área do menu, uma ficha no mesmo padrão:

- O que o usuário vê e o que a tela permite fazer.
- **De onde vêm os dados** (API oficial, banco, ou outro módulo) e com que frequência.
- Quais permissões controlam o acesso (papéis: admin, gestor, operador, visualizador, cliente).
- Quais tabelas do banco são lidas e escritas.
- Edge Functions envolvidas.
- Limitações conhecidas e o que ainda não funciona.

### Parte 3 — Passo a passo de conexão dos serviços externos (o heart da solicitação)

Esta é a parte mais importante e precisa ser **executável de verdade**: alguém que nunca viu o
projeto tem que conseguir seguir o passo a passo e deixar a integração funcionando.

Para **cada** serviço abaixo, no mesmo padrão:

**Serviços a cobrir** (ajustar ao que existir de fato no código — não inventar):
- **Supabase** (o banco) — projeto, Paper/SQL editor, migrations, Vault, RLS, Edge Functions.
- **Meta Ads** — token do sistema, Business Manager, contas de anúncio, Pixel e API de Conversões.
- **Google Ads** — conta do Google Cloud, OAuth, MCC, developer token, Google Ads API.
- **Google Cloud** — criação do projeto, credenciais OAuth, redirect URI, origens JavaScript.
- **WhatsApp** — três modos que o sistema suporta (aplicativo comum, API oficial/Meta Cloud,
  gateway não-oficial). Para cada um: o que é preciso, o que é oficial, o que exige cuidado.
- **Resend** (e-mail), **Vercel** (site/domínio), **Google Sheets** (exportação),
  **Google Agenda** (reuniões), e qualquer outro que o código mostre.

**O passo a passo de cada um precisa ter, neste formato:**

1. **Para que serve** e o que acontece quando não está conectado.
2. **Pré-requisitos** — o que já precisa existir (conta, empresa, perfil verificado, papel de admin).
3. **Passo a passo numerado**, escrito para quem está na tela do painel externo:
   - o nome **exato** do painel (ex.: "Meta Business Settings → Users → System users"),
   - o que clicar, o que copiar, o que colar;
   - um bloco "**onde colar no CRM**" apontando a tela e o campo exato.
4. **Como conferir que deu certo** — o que aparece na tela do CRM, o que aparece no painel externo,
   e um teste que o usuário pode fazer sozinho.
5. **Quando precisa refazer** — renovação, expiração, troca de conta, mudança de token.
6. **Problemas comuns** — o erro que aparece, o que significa, o que fazer.
7. **O que fica guardado** — nome do segredo no Vault, tabelas e colunas, e por quanto tempo.

**Regras específicas da Parte 3:**

- Cada passo tem que bater com o que o **código realmente exige** (nome do campo, formato do
  token, URL de callback real, nome do segredo no Vault). Ler o código antes de escrever.
- **Nenhum valor real de credencial** pode aparecer. Descrever o *formato* (ex.: "token com 28
  caracteres terminando em `abc123`") e o *onde colar*.
- Não descrever painel externo de memória: se não der para confirmar pelo código, marcar
  explicitamente "**a confirmar no painel**" em vez de afirmar.
- Quando houver mais de um caminho (ex.: WhatsApp oficial × não-oficial), explicar **qual escolher**
  e as consequências de cada um.

### Parte 4 — Referência técnica

Para quem vai mexer no código:

- Mapa: onde fica cada coisa (pastas, funções, tabelas, migrations).
- Banco: as tabelas principais em tabelas de referência (nome, para quê, campos-chave, ligações,
  retenção).
- Edge Functions: o que cada uma faz, o que espera de entrada, o que devolve.
- Permissões: matriz papel × ação.
- Convenções e armadilhas: pull o que está em `docs/claude/COMO-TRABALHAR.md` e `CLAUDE.md`.
- Como rodar e publicar: banco, testes, functions.

### Parte 5 — Índice e navegação

Um `docs/INDICE.md` (ou `docs/DOCUMENTACAO.md`) que funcione como sumário da documentação nova,
com links para cada documento criado, e uma seção "**onde estou agora**" com o estado real do
projeto (o que está no ar, o que é pendência, o que foi decidido e por quê).

### Entregáveis

- **Documentos novos** em `docs/documentacao/` (ou a pasta que fizer mais sentido no padrão atual),
  em Markdown, com sumário no início de cada um.
- **Índice geral** ligando tudo.
- **Links cruzados** entre os documentos (não deixar cada um isolado).
- **README.md da raiz**: acrescentar a entrada da documentação nova na lista, no mesmo formato
  das outras etapas.

### Como entregar

Comece pela **Parte 1** e pare. Para cada parte, antes de escrever:

1. Ler o código e as docs existentes que realmente cobrem o assunto.
2. Me mostrar em texto o que encontrou e o que pretende escrever (resumo, sem o documento inteiro).
3. Esperar o "pode fazer".

Ao final de cada parte, relatório curto com: o que foi criado, o que ficou de fora e por quê,
e a frase **"Aguardo o Pode avançar."**

### Primeira entrega

Agora: **investigue e me apresente a Parte 1** — visão geral do produto, mapa das áreas do menu,
glossário do domínio e a tabela de origem dos dados. Não escreva arquivo ainda.

Comece lendo `CLAUDE.md`, `README.md`, `docs/claude/ESTADO-ATUAL.md`, `docs/DOMINIO.md` e
`apps/web/src/components/layout/navigation.ts` (a ordem real do menu), e o código de
`apps/web/src/features/` para confirmar o que cada área faz.
