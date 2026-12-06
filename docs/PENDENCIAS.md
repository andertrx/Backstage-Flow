# Pendências — lembretes para você (Ander)

> Lista do que ficou para depois. Eu (Claude) confiro e lembro esta lista nos relatórios.
> Quando fizer um item, me avise que eu marco como feito.

## Aviso "cliente sem gastar" confirmado pela entrega — T5.36 (15/11/2026)
- [x] **Migration `20261114120000_wa_sem_gasto_entrega.sql` aplicada no banco** (15/11/2026, registrada no histórico de migrations). A sincronização já está gravando as leituras de entrega das contas.
- [x] **Teste SQL da fase rodado no banco de verdade** (`supabase/tests/etapa_t536_sem_gasto_entrega.sql`): 8 verificações OK de 8 (tudo desfeito no final).
- [x] **Site publicado** em 15/11/2026 (Vercel, `www.backstageflow.com.br`): a frase nova da tela já está no ar.
- [ ] **Conferir com uma conta de verdade**: uma conta que continua entregando não deve mais receber o aviso de "sem gasto" (é o objetivo da fase).

## Tracking T5 — pronto para cliente (08/11/2026)
- [ ] **Pixel de teste da agência:** passar só o **número** do Pixel (o token você cola no campo do CRM, nunca no chat) e o **código de teste** da aba "Testar eventos". Com isso fazemos o último passo da T5.4 (ver `docs/etapa-34-tracking/T5.4-JORNADA-COMPLETA.md`).
- [ ] **Conversas do WhatsApp (T5.7):** (1) ligar de novo "Guardar as conversas" no site e **confirmar o aviso de privacidade** (sem isso nada é guardado); (2) colocar o texto de aviso (o CRM mostra pronto) no site, no botão de WhatsApp ou na primeira mensagem; (3) **um advogado revisar** a Política de Privacidade e o contrato com os clientes. Ver `docs/etapa-34-tracking/T5.7-CONVERSAS-WHATSAPP.md`.
- [ ] **IA que sugere vendas (T5.6):** colar a **chave da Anthropic** (`sk-ant-…`) no campo do CRM (Tracking → Vendas sugeridas, só admin; nunca no chat) e ligar a IA; ligar "Guardar o texto por 2 dias para a IA" no site do cliente **só depois** de conferir que o contrato e a política de privacidade do cliente permitem (texto sugerido: "as conversas de atendimento podem ser analisadas por inteligência artificial por até 2 dias para identificar vendas; ficam guardados apenas o motivo e o contato da sugestão"). Ver `docs/etapa-34-tracking/T5.6-VENDAS-SUGERIDAS.md`.
- [ ] **Responde App (T5.2b pronta):** no formulário, cadastrar o webhook com o endereço e a chave de Contatos → Formulários de outros sistemas, ligar "guardar parâmetros de URL", enviar uma resposta de teste e usar "Sugerir pelos campos recebidos". **Não colar o Pixel no formulário** (para o Meta não contar o Lead duas vezes); o CRM manda pelo servidor.
- [ ] **Política de privacidade e contrato do cliente:** incluir que as conversas de WhatsApp podem ser analisadas para medir vendas (necessário para a T5.6, conversas guardadas por 30 dias).
- [ ] **Servidor do WhatsApp (etapa 44 e T5.3):** quando estiver no ar, em Tracking → Sites → "WhatsApp servidor" criar a conexão do cliente e cadastrar o webhook no servidor (endereço + chave). O primeiro aviso real confirma o formato (se for outro, ajusto o leitor). Sem a conta oficial do WhatsApp, o Meta recebe a venda como "conversa", não como anúncio de WhatsApp.
- [ ] **Stand-by (tarefa futura):** ligação com GoHighLevel e Kommo (a skill "Metrik" serve de modelo, mas com hash, token no cofre e sem contato duplicado).

## Tracking T5.35 — organizar o Tracking, a ficha do contato e a visão de marketing (12/11/2026) — plano fechado
- [x] **Aplicar no banco as três migrations novas** (aplicadas em 13/11/2026: `excluir_site`, `contact_rastreio` e `tracking_marketing`).
- [ ] **Publicar o site**: o deploy de 13/11/2026 já saiu com sucesso — falta só conferir em produção (o botão "Excluir site" e a etiqueta "Sem uso desde" em **Tracking → Sites**; a seção "Rastreio do contato" em **Contatos**; a visão "de onde veio cada venda" em **Painel → Marketing**; e o criativo do link em **Configurações → Ferramentas → Testar um link**).
- [x] O plano T5.35 está **fechado** (as 5 etapas): separar por cliente e por tipo de WhatsApp · excluir um site só · ficha de rastreio do contato · visão de marketing ("Marketing") · acabamento (site/conexão sem uso e criativo no testador de link).

## Central — prazo de guarda dos cartões excluídos (51.3, 07/11/2026)
- Tarefas e leads **excluídos** ficam guardados (somem das telas, aparecem só em Central → "Arquivados e excluídos"). Quando você decidir **por quanto tempo** guardar (ex.: 90 dias), eu crio a limpeza automática depois desse prazo. Até lá, ficam guardados.

## Planilhas da Inteligência de Resultados (21/10/2026)
- [ ] **Armored:** 441 linhas têm na coluna `utm_campaign` um nome de campanha que não existe no Meta como está escrito (ex.: "CP-36 … [LP]" na planilha; no Meta o CP-36 é "[FORM]" e o CP-37 é "[LP]"). O melhor é trocar a UTM para o ID (`utm_campaign={{campaign.id}}`, `utm_term={{adset.id}}`, `utm_content={{ad.id}}`), como a Vonks já faz. As linhas aparecem no aviso amarelo com "Ver linhas".

## Servidor MCP — conectar o Claude ao Backstage Flow (Etapa 40, 26/10/2026)
- [x] **Supabase → Authentication → OAuth Server:** ligar; em *Authorization path* colocar `/oauth/consent`; ligar **Allow dynamic client registration**. Salvar. (Hoje está desligado; sem isso o login do Claude não abre.)
- [x] (Feito: o Claude já está conectado, 26/10/2026.) No computador com o Claude Code: `claude mcp add --transport http --scope user backstage-flow https://www.backstageflow.com.br/mcp` → abrir o Claude Code → `/mcp` → backstage-flow → **Authenticate** → entrar no CRM → **Permitir**. Depois peça "use o backstage_status" e me conte o resultado (passo a passo em `docs/etapa-40-mcp/40-SERVIDOR-MCP.md`, seção 8).

## Envios semanais (Etapa 41, 27/10/2026)
- [ ] Em Central → Equipe, marcar a permissão **"Envios semanais"** para quem mais deve configurar os envios (o administrador já tem).
- [ ] Mandar **a mensagem, o dia e o horário** do envio semanal: os 25 grupos com quem marcar já estão conferidos; eu crio o envio.
- [x] (28/10: Ander criou a tarefa do ENV-001) No app do Claude **no computador**: criar **uma tarefa agendada por envio** (ex.: ENV-001), no dia do envio ~5 min depois do horário (ou todo dia), colando a instrução do botão **"Instrução da tarefa"** do card daquele envio. Precisa: conector do Backstage Flow, Claude no Chrome e WhatsApp Web logado (ver `docs/etapa-41-envios-semanais/41.5-CODIGO-DO-ENVIO.md`).
- [ ] (04/11) **Ativar as notificações da Central no celular e no computador** (hoje 0 aparelhos) para receber o aviso de aprovação do envio fora do CRM; conferir o e-mail do perfil. Ver `docs/etapa-41-envios-semanais/41.6-AVISOS-DE-APROVACAO.md`.

## Central — aviso de tarefa vencida no aparelho (36.17, 26/10/2026)
- [ ] Em cada aparelho (computador e celular): abrir o CRM → Central → aba **Notificações** → **Ativar neste aparelho** → Permitir → **Enviar teste**. Me diga se o aviso chegou (ainda não foi testado num aparelho real).
- [ ] **iPhone:** abrir o site no Safari → Compartilhar → "Adicionar à Tela de Início" → abrir pelo ícone e ativar por lá.

## Domínio backstageflow.com.br
- [x] 1. Vercel: domínio adicionado (27/09/2026)
- [x] 2. Registro.br: DNS apontado (27/09/2026)
- [x] 3. Supabase: Site URL e Redirect URLs (27/09/2026)
- [ ] **4. Google Cloud — só quando for conectar o Google Ads.** No cliente OAuth do CRM (APIs e serviços → Credenciais), adicionar:
  - URIs de redirecionamento autorizados: `https://www.backstageflow.com.br/configuracoes/integracoes/google/callback` e `https://backstageflow.com.br/configuracoes/integracoes/google/callback`
  - Origens JavaScript autorizadas: `https://www.backstageflow.com.br` e `https://backstageflow.com.br`

  Sem isso, o botão "Conectar Google Ads" dá erro de redirecionamento no Google.

## GitHub
- [ ] Deixar o repositório **privado** (em 27/09/2026 e de novo em **05/12/2026** o GitHub ainda informava "público"; caminho: Settings → General → Danger Zone → Change visibility → Private; com ele privado, a verificação automática gasta minutos do plano gratuito, ~25 min por envio na branch da refatoração). Teste: abrir github.com/andertrx/Backstage-Flow numa aba anônima → deve aparecer 404.

## Monitoramento (Etapa 37.3) — limpeza de 1 minuto, quando der
- [ ] No Supabase → SQL Editor, rodar estas 2 linhas:
  ```sql
  drop function if exists private.monitor_probe_tmp();
  drop function if exists public.monitor_alerts_list(boolean, integer), private.monitor_alerts_list_impl(boolean, integer);
  ```
  A 1ª é uma função vazia que sobrou de um teste meu. A 2ª é a lista antiga de alertas, trocada na 37.4 por `monitor_alerts_query` (a tela não usa mais a antiga).
  Nenhuma delas guarda dados. A minha ferramenta não consegue apagar coisas no banco sem uma confirmação que ela não mostra.

## Monitoramento (Etapa 37.5) — avisos por e-mail, quando quiser
- [ ] Em **Monitoramento → Configurações → Minhas notificações**, marcar "Por e-mail" (e, se quiser, os alertas de atenção ou o resumo diário). Hoje você recebe só no sistema (ícone no topo), que é o padrão.
  - Quando o primeiro e-mail chegar, me avise para eu marcar o envio real como testado.

## Publicação do servidor (Edge Functions) — proposta, só se você quiser
- [ ] **Publicação automática pelo GitHub.** Hoje, publicar as funções grandes (`sync`, `ad-accounts`) exige colar o arquivo inteiro à mão, o que é arriscado; por isso elas estão **mais novas no GitHub** do que no ar (ID do criativo da Etapa 37.1 e correção do saldo de 28/09 — o saldo já funciona pelo banco).
  - Solução: você cria um "token de acesso" no Supabase (Account → Access Tokens) e cola **só nos segredos do GitHub** (Settings → Secrets → Actions), nunca no chat. Aí eu crio a rotina que publica sozinha a cada envio.
  - Me avise se quiser; até lá eu aviso nos relatórios o que está pendente de publicar.

## Tracking / Meta
- [ ] Escolher o cliente piloto
- [ ] ID do Pixel (conjunto de dados) do piloto
- [ ] Token da API de Conversões (colar direto no CRM, nunca por chat)
- [ ] Código de teste do Meta (Gerenciador de Eventos → Testar eventos)
- [ ] Nos anúncios, colocar o ID da campanha no link (ver `docs/etapa-34-tracking/34.4-ATRIBUICAO.md`)
- [ ] No Gerenciador de Eventos do Meta: criar a **conversão personalizada "LeadLojista"** para otimizar campanhas pelo lojista
- [ ] Vendas (T3.2): em aberto. Quando houver cliente com sistema de vendas, cadastrar o webhook (passo a passo em `docs/etapa-34-tracking/T3.2-VENDAS-WEBHOOK.md`, seção 10)
- [ ] WhatsApp (T4.2): colocar o app da agência no **Tech Provider** do Meta e configurar em Integrações → WhatsApp (Coexistence). Passo a passo em `docs/etapa-34-tracking/T4.2-WHATSAPP-COEXISTENCE.md`, seção 4. Depois: ligar o número do cliente piloto no Tracking

## Segurança do login (Supabase → Authentication)
- [ ] Desligar cadastro aberto (só administradores criam usuários)
- [ ] Ligar a proteção contra senhas vazadas
- [ ] Ligar a verificação em duas etapas (MFA)

## Inteligência de Resultados (Etapa 39) — conta de serviço do Google
- [ ] Criar a conta de serviço no Google Cloud, colar a chave JSON em **Configurações → Integrações → Google Sheets** e clicar em **Testar conexão**. Passo a passo em `docs/etapa-39-inteligencia-de-resultados/39.1-CONEXAO-COM-A-PLANILHA.md`. **Nunca mande a chave por chat.**
- [ ] Compartilhar cada planilha de cliente com o e-mail que o CRM mostra, como **Leitor**.
- [ ] Em **Inteligência de Resultados**, escolher o cliente, conectar a planilha dele e clicar em **Atualizar agora**. Essa primeira leitura real é o teste final da Etapa 39 (depois disso, conferir a aba **Qualidade dos dados**).

## Tracking: prova com site real (análise de 10/11/2026 — testar quando o Ander avisar, em sessão com Sonnet)
- [ ] **Ander instala o `t.js` num site real** (Tracking → Sites → copiar o código; direto no HTML ou numa tag "All Pages" do GTM), navega, clica no WhatsApp e envia um formulário de teste. Se der, clica em 1 anúncio ativo do Meta e do Google do cliente.
- [ ] **Claude confere no banco** (sessão com Sonnet, quando o Ander avisar "instalei no site X"): visitas chegando (PageView/sessões com pageviews > 0), origem classificada (fbclid/gclid preenchidos), Contact do WhatsApp, Lead do formulário, fila do Meta enviando sem erro. Devolver laudo e corrigir o que travar.
- Contexto do diagnóstico: banco quase vazio (20 eventos, 14 sessões, 0 pageviews, 0 gclid/fbclid); a máquina funciona (CAPI 17 envios, 0 erros), falta tráfego real. Lista de melhorias no relatório da análise (1º site real, 2º overlay "ver meus eventos", 3º endereço próprio anti-bloqueador, 4º conversões de volta ao Google Ads).

## Limpeza dos dados de conversa (T5.23, 10/11/2026)
- [x] Função que apaga (`wa_unofficial_limpar`) aplicada e testada em 10/11/2026. Ver `docs/etapa-34-tracking/T5.23-PERIODO-DO-HISTORICO-E-LIMPEZA.md`.
- [x] (Feito em 16/11/2026: publicada pela CLI, versão 9 / MCP 1.6.0, conferida contra o repositório.) **Publicar a função `mcp`** (texto do guia atualizado na T5.22).

## Marcar pessoas (@) nos envios (T5.20, 09/11/2026)
- [ ] **Teste real da marcação:** num grupo de teste, ligar o grupo a um cliente e adicionar o seu número em "Pessoas a marcar" (Envios → aba Clientes, ou Ficha do cliente → Grupo do WhatsApp). Aprovar um envio de teste só com esse cliente e conferir se o WhatsApp mostra a marcação azul no fim da mensagem. Se não mostrar, me avise (ajusto o formato). (O botão "Enviar agora" não existe mais.)
- [ ] Adicionar as pessoas (número + apelido) de cada cliente (Envios → aba Clientes → "Pessoas a marcar").
- [x] (Feito em 16/11/2026, junto com a 1.6.0.) T5.22: publicar a função `mcp`.

## WhatsApp por API não oficial (Etapa 44, 06/11/2026)
- [ ] **Contratar o servidor de conexão** e seguir `docs/etapa-43-organizacao/44.1-SERVIDOR-PASSO-A-PASSO.md` (arquivos prontos em `infra/whatsapp-evolution/`). Eu acompanho cada passo.
- [ ] Ter o **chip separado** à mão para ler o QR Code (ou digitar o código) na primeira conexão. Cole a chave de acesso **só no campo do CRM**, nunca no chat.
- [ ] **Decidir como marcar pessoas (@)** no envio automático: guardar o identificador (com telefone) em tabela protegida (recomendo), achar pelo nome na hora, ou enviar sem marcar. Ver seção "Para decidir" do documento 44.1.
- [ ] **Testar o envio real** (44.3) assim que o servidor existir: conectar, ligar a trava, usar "Enviar agora" para um grupo de teu.
- [ ] **Avisos no WhatsApp (45.x):** criar um grupo só seu no WhatsApp para os avisos; na tela Integrações → Avisos no WhatsApp você escolhe o grupo e liga.
- [ ] (opcional) Colar aqui imagens das telas de WhatsApp e de agentes do sistema `itsmovcrm.com.br` para eu mapear o que ele tem.
- [ ] **Google Agenda (43.7):** responder 3 perguntas para eu fazer a sincronização automática das reuniões: agenda da empresa ou de cada pessoa; convidar os participantes pelo Google; só CRM → Google ou nos dois sentidos (recomendo só CRM → Google). Detalhes em `docs/etapa-43-organizacao/43.7-REUNIOES-ONBOARDING-E-GOOGLE-AGENDA.md`.
- [ ] **Google Agenda (46.0):** ler `docs/etapa-43-organizacao/46.0-PLANO-GOOGLE-AGENDA.md` e responder 2 perguntas (Workspace ou Gmail comum; convidar clientes e Meet automático). Antes da construção: ativar a Calendar API e o acesso `calendar.events` no Google Cloud.
- [ ] **Google Agenda (46.1):** no Google Cloud, adicionar aos URIs de redirecionamento do cliente OAuth: `https://www.backstageflow.com.br/google-agenda/retorno` e `https://backstageflow.com.br/google-agenda/retorno`; conferir se a tela de consentimento pode ser "Interna" (dispensa o vídeo). Depois conectar em Reuniões → Google Agenda.

## Subtarefas e responsável obrigatório (T5.32/T5.33, 11/11/2026)
- [x] (Feito em 16/11/2026: MCP 1.6.0 no ar, com subtarefas e `responsavel_id` obrigatório; `backstage_status` responde 1.6.0.) **Publicar a função `mcp`**. O fluxo do GitHub ("Publicar função do Supabase") continua sem o segredo `SUPABASE_ACCESS_TOKEN` funcionando (chega vazio); **não é mais necessário**, a publicação é feita pela CLI (`docs/etapa-40-mcp/40.5-PUBLICACAO-PELA-CLI.md`).
- [ ] Conferir com dados reais, quando houver: repetição de tarefa com subtarefas (roda de madrugada) e reunião → tarefa com responsável.
- [ ] Tarefas antigas sem responsável aparecem em vermelho ("Sem responsável"): definir um responsável nelas (filtro "Sem responsável" na Central de Tarefas).

## Campaign Builder (Etapa 35, 16/11/2026)
- [ ] **Publicar a função `ad-accounts`** (traz o botão "Conferir permissões" do token do Meta): `npx supabase functions deploy ad-accounts --project-ref dkatllzkmlzpginuzvis`. Depois clicar em Configurações → Integrações → Meta Ads → **Conferir permissões** e me dizer o que aparece (principalmente `ads_management`).
- [ ] Em **Criar campanhas → Quem pode o quê**, liberar criar/editar/publicar para quem for usar (gestor/operador).
- [ ] Conferir se a conexão nova do Meta (usuário do sistema "Backstage Flow - By STG") sincronizou todas as contas; se alguma der erro, me avisar qual.
- [ ] Para a primeira publicação real (fase 35.4): escolher o cliente/conta de teste (campanha **Pausada**).

## QR Code do WhatsApp por cliente (T5.38, 16/11/2026)
- [ ] **Publicar a função `wa-instance`** (fase A): `supabase.cmd functions deploy wa-instance --remote=dkatllzkmlzpginuzvis --use-api --yes`.
- [x] (Feito em 16/11/2026) **Account Manager** conecta o WhatsApp dos clientes dele por um cartão na ficha do Onboarding, sem abrir o Tracking. Ele não cadastra o número: isso continua com administrador e gestor.
- [ ] No primeiro teste real (Acollar): ter o **celular do cliente na mão** para ler o QR Code, e confirmar que o servidor de WhatsApp aceita mais um chip.

## Criador de campanhas direto no Meta (27/11/2026)
- [x] Decisões do Ander: criativos pelo **Google Drive** (conta de serviço, só leitura); token do Meta com `ads_management` já concedido (informado pelo Ander).
- [x] **Fase A pronta** (função `meta-builder` v1): pixel e públicos da conta e "Validar com o Meta" (só a campanha). Ver `docs/etapa-35-campaign-builder/35.3-FASE-A-LISTAS-E-VALIDAR.md`.
- [ ] **Teste real da Fase A:** abrir um rascunho de uma conta real e clicar em "Validar com o Meta"; me dizer o que apareceu (ok, recusa ou falta de permissão). Conferir se pixels e públicos aparecem.
- [x] **Fase B pronta** (27/11/2026): botão "Publicar no Meta (pausado)", função `meta-builder` v2, tabelas `publish_operations` e `publish_items`. Ver `docs/etapa-35-campaign-builder/35.4-FASE-B-PUBLICAR.md`.
- [ ] **Primeira publicação real (Ander):** escolher uma **conta de teste**, montar um rascunho simples (objetivo Tráfego, meta Cliques no link, 1 conjunto, 1 anúncio com o endereço https de uma imagem) e clicar em Publicar. Conferir no Gerenciador de Anúncios que tudo ficou **Pausado**. Me dizer o resultado (ou o erro do Meta) para eu ajustar os campos.
- [x] **Fase C pronta** (27/11/2026, imagens JPG/PNG; vídeo fica para depois). Ver `docs/etapa-35-campaign-builder/35.5-FASE-C-GOOGLE-DRIVE.md`. Usa a conta de serviço que **já existe** (a das planilhas).
- [x] **Fase D pronta** (28/11/2026): opções iguais às do Meta (metas por objetivo, destino WhatsApp/Messenger/Direct, formulário no anúncio). Ver `docs/etapa-35-campaign-builder/35.6-FASE-D-OPCOES-DO-META.md`. **Não testado no Meta de verdade:** na primeira publicação com mensagens ou formulário, conferir o resultado e avisar.
- [x] **Fases E, F e G prontas** (28/11/2026): cidades com raio, interesses, Advantage+, lista de formulários e vídeo do Drive. Ver `35.7-FASES-E-F-PUBLICOS-E-FORMULARIOS.md` e `35.8-FASE-G-VIDEO.md`. **Nada testado no Meta de verdade**: na primeira publicação com cidade/interesse, formulário ou vídeo, conferir o resultado e avisar.
- [x] **Fase H pronta** (28/11/2026): post que já existe (Engajamento com a publicação e Visitas ao perfil). Ver `35.9-FASE-H-POST-EXISTENTE.md`. **Não testado no Meta de verdade.**
- [x] **Plano da Esteira de criativos** (28/11/2026): `35.10-PLANO-ESTEIRA-DE-CRIATIVOS.md`. Posicionamentos confirmados pelo Ander.
- [x] **Fase J.0 (sondagem)** feita na Acelera Atacado: `35.11-FASE-J0-SONDAGEM-NO-META.md`. Ficaram 2 criativos de teste na biblioteca da conta ("[TESTE CRM - NAO USAR]"); não são anúncios. Falta confirmar 2 vídeos + 3 textos no mesmo criativo (indicar um anúncio feito assim no Gerenciador, se existir).
- [x] **Fase J.1 (Controle total)** pronta: `35.12-FASE-J1-CONTROLE-TOTAL.md`. Falta o Ander fazer **uma publicação real de teste (pausada)** para confirmar que o Meta aceita as 84 melhorias desligadas pela API direta.
- [x] **Fase J.2 (Esteira de criativos)** pronta: `35.13-FASE-J2-ESTEIRA-DE-CRIATIVOS.md`. Pergunta da J.0 respondida pelo anúncio da Vonks (2 vídeos + 3 textos no mesmo criativo). Falta o Ander fazer **a primeira subida real** (pausada) num conjunto, com 1 par de vídeos, e me contar o resultado.
- [x] **Fase J.3 (Biblioteca de textos)** pronta: `35.14-FASE-J3-BIBLIOTECA-DE-TEXTOS.md`.
- [x] **Fase J.5 (Modelos de campanha)** pronta: `35.15-FASE-J5-MODELOS-DE-CAMPANHA.md`. Falta só um teste real: copiar uma campanha da Vonks e conferir o rascunho (só leitura no Meta).
- [x] **Fase J.4 (vídeos grandes, até 500 MB)** pronta: `35.16-FASE-J4-VIDEOS-GRANDES.md`.
- [x] **Teste real da esteira + J.4 (29/11/2026, Vonks, conjunto CJ-01 da CP-7.6)**: par 001 (186 MB vertical + 107 MB Feed) enviado em partes pelo CRM; anúncio "001" criado PAUSADO com 2 vídeos por posicionamento, 3 textos e 3 títulos, sem melhorias automáticas (conferido no Meta). Antes foi preciso mudar o app do Meta de Desenvolvimento para Publicado (erro "app em modo de desenvolvimento").
- [ ] **Instalar o código de rastreio no catálogo Tabelo da Prata e Pérola** (02/12/2026; **confirmado de novo em 03/12**: nos 3 dias anteriores nenhum pedido chegou à função `track` e a página, aberta num navegador real, não carrega o `t.js` nem o Pixel): a página `tabelo.com.br/c/prataeperola` não tem o código do CRM nem o Pixel. Ver se a Tabelo aceita código próprio (`docs/etapa-34-tracking/T5.42-ENDERECO-EXATO-DO-SITE.md`).
- [ ] **Criativos ativos** (01/12/2026, `docs/etapa-55-criativos-ativos/55.2-TELA-CRIATIVOS-ATIVOS.md`): no menu. Colar a função `meta-builder` v16 (`meta-builder-v16-para-colar.ts`) para o "Um de cada criativo" juntar pelo vídeo/imagem (até lá junta pelo nome). Conferir com a Vonks.
- [ ] **Último contato (Etapa 56):** cadastrar os números da equipe em Configurações → Integrações → "Números da equipe" e, em alguns dias, conferir se as mensagens do time aparecem como "time da agência" (`docs/etapa-56-ultimo-contato/56-ULTIMO-CONTATO-COM-O-CLIENTE.md`).
- [ ] **Aviso de cliente vermelho (Etapa 57):** no próximo ciclo (08:07 ou 16:07) conferir se os avisos chegam no sino e para quem. Reexecutar `supabase/tests/t57_aviso_cliente_vermelho.sql` quando o Supabase aceitar a aprovação.
- [ ] **Número principal (Etapa 58):** em Integrações → Números da equipe, cadastrar o seu número como principal (final 6623) e o do pessoal da agência com o nome de cada um.
- [ ] **Saldos acabando (Etapa 59):** conferir no Dashboard se a lista bate com as contas reais e ajustar em "Configurar aviso" os dias e horários do pop-up (padrão: 2 dias, 09:00 e 15:00).
- [ ] **Aviso do CRM conta como contato (Etapa 60):** migração aplicada e testada. Falta só conferir, no próximo envio do CRM, se a mensagem aparece como "aviso do CRM" no Relacionamento.
- [x] **Proteção contra senha vazada (Etapa 64, R2 — 06/12/2026):** não disponível no plano gratuito do Supabase (confirmado pelo Ander: plano gratuito). Alternativa gratuita, se quiser: verificação em 2 etapas para o administrador (precisa de tela nova; só com pedido). Atenção: **não ligar o Captcha** em Attack Protection — a tela de login do CRM não tem captcha e ninguém conseguiria entrar.
- [ ] **(Claude) Remover a cópia antiga `private.ri_rows_antes_2026_12_06` (Etapa 64, R4):** aprovado pelo Ander em 06/12 para "mais para frente". Fazer a partir de **20/12/2026**, se a tela Resultados seguir sem problemas; antes, rodar `supabase/tests/t64_r4_ri_rows.sql` uma última vez. Depois disso o script de reversão da R4 deixa de funcionar.
- [ ] **Chave do Supabase no GitHub (Etapa 64, R1 — 05/12/2026):** sem ela o botão "Publicar função do Supabase" não funciona (testado: falhou com "Access token not provided"). Passos: (1) Supabase → seu avatar → **Account preferences → Access Tokens → Generate new token** (nome: "GitHub publicar funções"); (2) GitHub → repositório → **Settings → Secrets and variables → Actions → New repository secret**, nome `SUPABASE_ACCESS_TOKEN`, cole o token **só ali** (nunca no chat). Depois disso eu publico a `meta-builder` v16 (Criativos ativos por vídeo/imagem) e as funções que estão atrás do repositório.
- [ ] **Contratos (Etapa 63.1):** cadastrar o contrato de cada cliente na aba "Contrato" da ficha (fee, dia do vencimento, início). Sem isso, as cobranças (63.2) e o painel Financeiro (63.3) ficam vazios.
- [ ] **Contato por fora (Etapa 61):** teste do banco feito (5 verificações OK). Falta só registrar uma ligação de verdade no Relacionamento para conferir.
- [ ] **Conferir no Meta a primeira venda sem valor** (03/12/2026, `docs/etapa-34-tracking/T5.45-VENDA-SEM-VALOR.md`): marcar uma venda sem valor na Prata e Pérola e ver no Gerenciador de Eventos se o Meta aceitou o Purchase com valor 0.
- [ ] **Conferir as 6 possíveis vendas da Prata e Pérola** (02/12/2026): a leitura do mês (T5.44) sugeriu 6 vendas. Conferir em Tracking → Painel → Conversas e marcar ou descartar. Amanhã (3h), ver se a rodada automática diz "0 sugestões" ou só as conversas novas.
- [x] **Botão "Analisar conversas agora"** (02/12/2026, `docs/etapa-34-tracking/T5.43-ANALISE-IA-NA-HORA.md`): publicado e testado na Prata e Pérola. Nada pendente do Ander; quando quiser, teste o botão pelo celular.
- [x] **Reconectar o WhatsApp da Prata e Pérola** (01/12/2026; conectado de novo em 02/12): desconectado desde 24/11; sem conversas novas a IA não sugere vendas (`docs/etapa-34-tracking/T5.40-SITUACAO-DAS-VENDAS-SUGERIDAS.md`).
- [ ] **Esteira em vários conjuntos** (01/12/2026, `35.20-ESTEIRA-VARIOS-CONJUNTOS.md`): publicada (meta-builder v14) e ligada no site. Falta a primeira subida real em 2 conjuntos, conferindo no Gerenciador.
- [x] **Pixel e posicionamentos na esteira** (29/11/2026, `35.18-ESTEIRA-PIXEL-E-POSICIONAMENTOS.md`): "Copiar do anúncio" copia o pixel (marcado ou não) e onde vai o vertical; caixa para escolher Stories/Reels/in-stream. Falta conferir na próxima subida real.
- [ ] Rascunho de teste "[TESTE CRM - PAUSADO] 001" no Gerenciador da Vonks (criado pela ferramenta do Meta, não pelo CRM): pode ser descartado.
- [ ] **Mensagem de abordagem dentro do anúncio (WhatsApp)**: o Meta guarda essas mensagens na conta do WhatsApp Business (sequência de boas-vindas), não no anúncio. Para o CRM ligar sozinho, precisamos do acesso à conta do WhatsApp Business de cada cliente. Por enquanto a biblioteca guarda as mensagens para copiar. Decisão do Ander: vale buscar esse acesso?
- [ ] **Ander (2 passos):** (1) Google Cloud, projeto `backstage-flow`: ativar a **Google Drive API**; (2) Drive: compartilhar a pasta principal dos criativos com `crm-leitura@backstage-flow.iam.gserviceaccount.com` como **Leitor**. Depois, no rascunho, "Escolher do Google Drive". Sugestão: adicionar mais uma pessoa como Proprietário do projeto no Google Cloud.
- [x] **Vídeo no Criador**: feito na Fase J.6 (`35.17-FASE-J6-VIDEOS-GRANDES-NO-CRIADOR.md`), até 500 MB em partes. Falta teste real: publicar (pausado) uma campanha com um vídeo grande do Drive.

## Fase C do WhatsApp por cliente, Criador e limpeza (21/11/2026)
- [x] (Feito em 27/11/2026: **8 verificações OK de 8**, tudo desfeito no final.) **Rodar o teste SQL da Fase C** (`supabase/tests/wa_saude_clientes.sql`).
- [x] (Feito em 27/11/2026: migration `20261127182033_limpeza_fila_e_log_do_meta`, o arquivo saiu de `pendente/` para `supabase/migrations/`; na hora não havia nenhuma linha com mais de 90 dias para apagar.) **Aplicar a limpeza técnica do banco** (`limpeza_fila_e_log_do_meta.sql`): apaga só dados técnicos com mais de 90 dias (fila e registro de chamadas ao Meta já enviados/descartados; nunca compras, vendas, contatos, conversas, leads nem eventos do site). Aplicar como migração `limpeza_fila_e_log_do_meta` (e então mover o arquivo para `supabase/migrations/`). Se o Ander decidir não aplicar, apagar o arquivo.
- [ ] Conferir no sino, na próxima vez que o WhatsApp de um cliente cair, se o aviso chega ao administrador e ao Account Manager (a função `wa-health` roda a cada 5 minutos e nunca foi chamada ao vivo daqui).
- [x] **Criador de Anúncios** (o que gerava o pedido para o Claude): **removido em 30/11/2026**, a pedido do Ander. Tela, rotas e as tabelas `ads_builder_modelos` e `ads_builder_pedidos` foram apagadas. A criação de anúncios fica no **Criar campanhas** e na **esteira (Subir criativos)**.
- [x] (Feito em 27/11/2026: migration `20261127190000_desfazer_arquivamento` aplicada; botão "Desfazer" no aviso ao arquivar contato, rascunho de campanha e regra de monitoramento; testado no banco com contato e rascunho reais, desfeito no fim; a regra não pôde ser testada no banco porque só existe a regra global.) **"Desfazer" ao arquivar** (Etapa 54.1): precisa de funções novas no banco para desarquivar contato, rascunho de campanha e regra de monitoramento (hoje só há "arquivar"). Depende da aprovação do Supabase funcionar. Depois disso, o aviso de retorno já existente ganha o botão "Desfazer".

- [ ] **Publicar a função `sync` (R8, 06/12/2026):** depende do segredo `SUPABASE_ACCESS_TOKEN` no GitHub (o mesmo das outras funções). Depois de criado, rodar "Publicar função do Supabase" para `sync` e então preencher o histórico de 02/11 em diante. Sem isso, os dois clientes cujo resultado principal é uma ação seguem com "—" nos períodos recentes. Veja `docs/etapa-64-auditoria/R8-ACOES-DO-RELATORIO.md`.
