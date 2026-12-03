# 7. Pendências em aberto

> **70 itens** marcados como pendentes em `docs/PENDENCIAS.md` (03/12/2026). Este capítulo
> organiza por assunto, diz **quem resolve** cada um e **por que importa**.
>
> O número da coluna **#** é a **linha do item dentro de `docs/PENDENCIAS.md`**, conferido em
> 03/12/2026 — serve para achar o texto completo rápido.
>
> Legenda: **Ander** = só o dono pode fazer (precisa de acesso a painel externo).
> **Claude** = pode ser feito pela equipe técnica, com o banco ou o código.
> **Decisão** = depende de uma escolha do dono antes de qualquer trabalho.

---

## 7.1 Publicação — o que está no GitHub e não está no ar

> **Este é o bloco mais importante.** Vários itens aqui explicam por que alguma coisa "não
> funciona" mesmo estando no código.

| # | O que | Quem | Por que importa |
|---|---|---|---|
| 7 | Aplicar no banco as 4 migrations novas (`capi_overview_fix`, `tracking_consent_version`, `tracking_limpeza_diaria`, `alerta_capi`) | Claude | Sem elas: o painel do CAPI não conta os erros pelo tempo certo, não existe "versão do consentimento" por site, a limpeza automática não roda e o alerta "Conversões não estão indo ao Meta" não aparece. **E, se o site for publicado antes disso, a lista de containers do Tracking dá erro** (a coluna `consent_version` ainda não existe no banco de produção) |
| 8 | Publicar a Edge Function `capi-sender` | Claude | Sem ela, a fila do CAPI não é enviada ao Meta |
| 9 | Publicar o site (parte visual do menu e do cabeçalho) | Claude | A parte visual entra junto com o resto |
| 10 | Rodar os avisos de segurança do Supabase depois das migrations | Claude | Confere se as regras de segurança continuam valendo |
| 79 | Publicação automática pelo GitHub | Decisão | Hoje, publicar as funções grandes (`sync`, `ad-accounts`) exige colar o arquivo inteiro à mão — é arriscado, e por isso **elas estão mais novas no GitHub do que no ar** |
| 140 | Publicar a função `wa-instance` | Claude | É o que habilita conectar o WhatsApp de cada cliente por QR Code |
| 163 | Colar a função `meta-builder` v16 | Ander | Sem ela, o "Um de cada criativo" (Etapa 55.2) junta pelo nome, não pelo vídeo/imagem |
| 29 | Conferir em produção o que saiu no deploy de 13/11 | Ander | Botão "Excluir site", etiqueta "Sem uso desde", "Rastreio do contato", visão "de onde veio cada venda", criativo do link |

---

## 7.2 Tracking e Meta — para fechar com um cliente piloto

| # | O que | Quem | Por que importa |
|---|---|---|---|
| 84 | Escolher o cliente piloto | Ander | Sem cliente, o tracking não é testado de verdade |
| 85 | ID do Pixel (conjunto de dados) do piloto | Ander | É o que recebe as conversões |
| 86 | Token da API de Conversões | Ander | Cola direto no CRM, **nunca por chat** |
| 87 | Código de teste do Meta | Ander | Vem do Gerenciador de Eventos → Testar eventos |
| 88 | Colocar o ID da campanha no link do anúncio | Ander | Sem isso, a atribuição não fecha |
| 89 | Criar a conversão personalizada "LeadLojista" | Ander | Permite otimizar a campanha pelo lojista |
| 19 | Pixel de teste da agência | Ander | Fecha o último passo da T5.4 |
| 104 | Instalar o `t.js` num site real | Ander | O teste final: navegar, clicar no WhatsApp, enviar formulário |
| 105 | Conferir no banco que os eventos chegaram | Claude | PáginaView, origem classificada, Contact, Lead, fila do Meta sem erro |
| 16 | Conferir com uma conta de verdade que o aviso de "sem gasto" sumiu | Ander | É o objetivo da fase |
| 36 | Corrigir as UTM da planilha da Armored | Ander | 441 linhas têm nome de campanha que não existe no Meta como está escrito |
| 90 | Sistema de vendas: cadastrar o webhook | Ander | Quando algum cliente tiver sistema de vendas. Passo a passo em `docs/etapa-34-tracking/T3.2-VENDAS-WEBHOOK.md`, seção 10 |
| 22 | Responde App: cadastrar o webhook | Ander | Testar formulário de outro sistema. **Não colar o Pixel no formulário** (o CRM manda pelo servidor) |
| 162 | Instalar o código de rastreio no catálogo Tabelo da Prata e Pérola | Ander | Em 3 dias nenhum pedido chegou à função `track` e a página não carrega o `t.js` nem o Pixel. Falta ver se a Tabelo aceita código próprio (`docs/etapa-34-tracking/T5.42-ENDERECO-EXATO-DO-SITE.md`) |
| 164 | Conferir no Meta a primeira venda sem valor | Ander | Marcar uma venda sem valor e ver no Gerenciador de Eventos se o Meta aceitou o Purchase com valor 0 (`docs/etapa-34-tracking/T5.45-VENDA-SEM-VALOR.md`) |
| 165 | Conferir as 6 possíveis vendas da Prata e Pérola | Ander | A leitura do mês sugeriu 6 vendas: marcar ou descartar em Tracking → Painel → Conversas |

---

## 7.3 WhatsApp

| # | O que | Quem | Por que importa |
|---|---|---|---|
| 20 | Ligar "Guardar as conversas" e confirmar o aviso de privacidade; colocar o texto no site; **advogado revisar** o contrato | Ander | Sem isso, **nenhuma** conversa é guardada |
| 23 | Política de privacidade e contrato: incluir a análise de conversas | Ander | Necessário para a IA que sugere vendas |
| 91 | App da agência no **Tech Provider** do Meta (Coexistence) | Ander | Sem a conta oficial, o Meta recebe a venda como "conversa", não como anúncio de WhatsApp |
| 118 | Contratar o servidor de conexão | Ander | `infra/whatsapp-evolution/` já tem o Docker Compose pronto |
| 119 | Ter o chip separado para ler o QR Code na primeira conexão | Ander | Precisa do chip em mãos |
| 120 | **Decidir** como marcar pessoas (@) no envio automático | Decisão | Guardar o identificador em tabela protegida (recomendado), achar pelo nome, ou não marcar |
| 121 | Testar o envio real assim que o servidor existir | Ander | Conectar, ligar a trava, "Enviar agora" num grupo seu |
| 113 | Teste real da marcação num grupo de teste | Ander | Confirmar se o WhatsApp mostra a marcação azul no fim |
| 114 | Adicionar as pessoas (número + apelido) de cada cliente | Ander | Sem isso, ninguém é marcado |
| 122 | Criar um grupo só seu no WhatsApp para os avisos | Ander | A tela de Integrações precisa de um grupo escolhido |
| 142 | Primeiro teste real da Fase A (Acollar) | Ander | Celular do cliente na mão para ler o QR Code |
| 178 | Conferir se o aviso de queda do WhatsApp chega ao admin e ao Account Manager | Ander | A função `wa-health` roda a cada 5 min e nunca foi chamada ao vivo |
| 123 | (Opcional) Mapear o sistema `itsmovcrm.com.br` | Ander | Precisaria de telas do sistema |
| 171 | **Decidir** se vale buscar acesso à conta do WhatsApp Business do cliente | Decisão | Hoje as mensagens de abordagem ficam na biblioteca para copiar |

---

## 7.4 Google

| # | O que | Quem | Por que importa |
|---|---|---|---|
| 56 | Google Cloud: ajustar o cliente OAuth do Google Ads (redirect URI e origens JavaScript) | Ander | **Só quando** for conectar o Google Ads |
| 99 | Criar a conta de serviço e colar a chave JSON em **Integrações → Google Sheets** | Ander | Sem a chave, não há Inteligência de Resultados |
| 100 | Compartilhar cada planilha de cliente com o e-mail do CRM, como **Leitor** | Ander | Sem compartilhamento, a leitura volta vazia |
| 101 | Primeira leitura real: escolher o cliente, conectar a planilha e "Atualizar agora" | Ander | É o teste final da Etapa 39 |
| 172 | Google Cloud: ativar a **Google Drive API** e compartilhar a pasta de criativos | Ander | Habilita "Escolher do Google Drive" no rascunho |
| 124 | **Decidir** como a Agenda funciona (3 perguntas) | Decisão | Agenda da empresa ou de cada pessoa; convidar participantes; sentido da sincronização |
| 125 | **Decidir** o escopo do Google Agenda (2 perguntas) | Decisão | Workspace ou Gmail comum; convidar clientes e Meet automático |
| 126 | Google Cloud: Calendar API, escopo `calendar.events` e URIs `/google-agenda/retorno` | Ander | Sem isso, não há conexão de Agenda |

---

## 7.5 Segurança

| # | O que | Quem | Por que importa |
|---|---|---|---|
| 63 | Deixar o repositório GitHub **privado** | Ander | Em 27/09/2026 ainda estava público. Teste: abrir em aba anônima → tem que dar 404 |
| 94 | Desligar cadastro aberto | Ander | Só administradores criam usuários |
| 95 | Ligar a proteção contra senhas vazadas | Ander | Blacklist do Supabase |
| 96 | Ligar a verificação em duas etapas (MFA) | Ander | Protege o admin |

---

## 7.6 Monitoramento e Central de Operações

| # | O que | Quem | Por que importa |
|---|---|---|---|
| 75 | Marcar "Por e-mail" em **Monitoramento → Minhas notificações** | Ander | Hoje o aviso chega só no sino do sistema |
| 65 | Limpeza de 1 minuto no Monitoramento (37.3) | Ander | Otimização, só quando der |
| 43 | Em Central → Equipe, marcar a permissão "Envios semanais" | Ander | Define quem configura os envios |
| 44 | Mandar a mensagem, o dia e o horário do envio semanal | Ander | Os 25 grupos já estão conferidos |
| 46 | Ativar as notificações da Central no celular e no computador | Ander | Hoje: 0 aparelhos |
| 49 | Em cada aparelho: ativar as notificações e enviar um teste | Ander | Ainda não foi testado num aparelho real |
| 50 | iPhone: adicionar à Tela de Início e ativar por lá | Ander | — |
| 130 | Conferir com dados reais: tarefa com subtarefa e reunião que vira tarefa | Claude | O código está pronto; falta o caso real |
| 131 | Definir responsável nas tarefas antigas "Sem responsável" | Ander | Aparecem em vermelho |

---

## 7.7 Campaign Builder e Criador

| # | O que | Quem | Por que importa |
|---|---|---|---|
| 134 | Publicar a função `ad-accounts` (traz o botão "Conferir permissões") | Claude | Sem ela, não há como conferir o token do Meta |
| 135 | Em **Criar campanhas → Quem pode o quê**, liberar criar/editar/publicar | Ander | Define quem opera a área |
| 136 | Conferir se a conexão nova do Meta sincronizou todas as contas | Ander | Se alguma der erro, avisar qual |
| 137 | Primeira publicação real: escolher cliente/conta de teste (pausada) | Ander | — |
| 147 | Teste real da Fase A: "Validar com o Meta" | Ander | Confere se pixels e públicos aparecem |
| 149 | Primeira publicação real: rascunho simples e clicar em Publicar | Ander | Tem que chegar **Pausado** no Gerenciador |
| 170 | Descartar o rascunho de teste "[TESTE CRM - PAUSADO] 001" no Gerenciador | Ander | Não é anúncio do CRM |
| 168 | Primeira subida real da esteira em 2 conjuntos | Ander | Conferir no Gerenciador |

---

## 7.8 Decisões em aberto (dependem do dono)

Estas **travam** o trabalho seguinte. Cada uma tem um caminho recomendado na documentação.

| # | Decisão | Recomendação do projeto |
|---|---|---|
| 120 | Como marcar pessoas (@) no envio automático | Guardar o identificador em tabela protegida |
| 124 | Agenda da empresa ou de cada pessoa? Convida participantes? Sentido da sincronização? | Só CRM → Google |
| 125 | Workspace ou Gmail comum? Convida clientes e Meet automático? | — |
| 171 | Vale buscar acesso à conta do WhatsApp Business do cliente? | Decisão do dono |
| 25 | Ligação com GoHighLevel e Kommo (stand-by) | O modelo "Metrik" serve: hash, token no cofre, sem contato duplicado |
| 79 | Publicação automática pelo GitHub? | Resolve o descompasso entre GitHub e produção |
| 91 | App no Tech Provider do Meta? | Necessário para anúncio de WhatsApp |

---

## 7.9 Itens de baixa prioridade

| # | O que | Quem |
|---|---|---|
| 108 | Limpeza dos dados de conversa (T5.23) | Ander |
| 128 | Subtarefas e responsável obrigatório | Claude |
| 132 | Tarefas repetidas rodando de madrugada | Claude |
| 23 | Revisão jurídica da Política de Privacidade e do contrato | Advogado |
| 123 | Mapear o `itsmovcrm.com.br` | Ander |

---

## 7.10 Como ler esta lista

A lista original, com o texto completo de cada item e os links, está em
**`docs/PENDENCIAS.md`**. Este capítulo é o **índice por assunto** — ele diz de onde começar.

**Ordem sugerida de ataque:**

1. **Publicação** (7.1) — derruba o que está parado por causa de versão.
2. **Segurança** (7.5) — quatro itens, dois minutos cada, e um fecha uma porta aberta.
3. **Google Ads** (7.4) — é a metade do produto de anúncios.
4. **Tracking piloto** (7.2) — fecha o ciclo de ponta a ponta com um cliente.
5. **WhatsApp** (7.3) — o maior bloco, e o que mais depende de terceiros.

---

**Anterior:** [Capítulo 6 — Dados, privacidade e segurança](06-DADOS-PRIVACIDADE-SEGURANCA.md) ·
**Próximo:** [Capítulo 8 — Glossário](08-GLOSARIO.md)
