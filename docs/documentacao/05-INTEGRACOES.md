# 5. Conectar os serviços externos

> Guia passo a passo para deixar cada serviço externo conectado. Todas as telas citadas são do
> **Backstage Flow**; os painéis externos são do serviço em questão.
>
> **Regra de ouro:** nenhuma credencial vai para o chat, para um arquivo ou para o Git. Tudo é
> colado no **campo do CRM** ou no **Vault do Supabase**.

## 5.0 Antes de começar

### Onde cada credencial deve ficar

| Credencial | Onde colar | Por quê |
|---|---|---|
| Token do Meta (usuário do sistema) | **Configurações → Integrações → Meta Ads** (campo do CRM) | Vira segredo do Vault; nunca mais aparece |
| Token da API de Conversões (CAPI) | **Tracking → Sites → (site) → Envio ao Meta** | O mesmo: campo do CRM |
| Client ID / Secret do Google Ads | **Supabase → Edge Functions → Secrets** | São segredos do servidor |
| Developer token do Google Ads | **Supabase → Edge Functions → Secrets** | Idem |
| Chave JSON da conta de serviço (Sheets) | **Configurações → Integrações → Google Sheets** | Campo do CRM |
| Chave da API do Resend | **Configurações → Integrações → E-mail** | Campo do CRM |
| Chave da Anthropic (IA) | **Tracking → Vendas sugeridas** (só admin) | Campo do CRM |
| Chave de acesso do gateway WhatsApp | **Configurações → Integrações → WhatsApp (servidor)** | Campo do CRM |

### Os segredos do servidor (Supabase → Edge Functions → Secrets)

O sistema usa estes nomes de variável de ambiente:

```
GOOGLE_ADS_DEVELOPER_TOKEN     GOOGLE_OAUTH_CLIENT_ID
GOOGLE_OAUTH_CLIENT_SECRET     META_APP_SECRET
META_GRAPH_VERSION             GOOGLE_ADS_API_VERSION
```

E estes segredos dentro do **Vault** do banco:

```
google_sheets_key     resend_api_key      anthropic_api_key
wa_gateway_key        vapid_private_jwk   sync_cron_secret
```

### Os endereços do sistema

| Endereço | Para que serve |
|---|---|
| `https://www.backstageflow.com.br` | Site principal (Vercel, projeto `web`) |
| `https://www.backstageflow.com.br/t.js` | Script de tracking instalado nos sites dos clientes |
| `https://<project>.supabase.co/functions/v1/<função>` | Endereço de cada Edge Function |

**Project ref do Supabase:** `dkatllzkmlzpginuzvis` (projeto `backstage-flow-dev`).

---

## 5.1 Meta Ads — conectar a agência

### Para que serve
Ligar as contas de anúncio do Meta (Facebook e Instagram) para o CRM ler campanhas, conjuntos,
anúncios e métricas. É a base do Dashboard e do Relatório.

### O que acontece se não estiver conectado
Os clientes aparecem sem contas, o Dashboard fica vazio e nenhum relatório sai.

### Pré-requisitos
- Um **Business Manager** da agência.
- Um **app do Meta** criado em `developers.facebook.com`, do tipo **Empresa**, ligado à sua BM.

### Passo a passo

**1. Criar o app (só se ainda não tiver)**
`developers.facebook.com` → **Meus apps** → **Criar app** → tipo **Empresa** → ligado ao
Business Manager da agência.

**2. Colocar o app em modo Publicado**
Em `developers.facebook.com` → seu app → **Configurações → Básico** → **Publicar app**.
Sem isso, o Meta recusa a criação de campanhas com o erro *"app em modo de desenvolvimento"*.

**3. Criar o usuário do sistema**
Meta Business Suite → **Configurações do negócio** → **Usuários** → **Usuários do sistema**
→ **Adicionar**. Nome: "Backstage Flow". Função: **Funcionário** (ou Administrador).

**4. Atribuir os ativos**
Na mesma tela, **Atribuir ativos** → **Contas de anúncios** → marque as contas dos clientes com
permissão de **visualização**. Faça o mesmo com as **Páginas**, se quiser ver o Instagram
vinculado.

**5. Gerar o token**
**Gerar novo token** → escolha o app da agência → marque:

| Permissão | Para que serve | Obrigatória |
|---|---|---|
| `ads_read` | Ler campanhas e métricas | **Sim** |
| `business_management` | Listar contas, páginas e Instagram | **Sim** |
| `pages_show_list` | Escolher a página do anúncio | Para o Instagram |
| `instagram_basic` | Escolher o perfil do Instagram | Para o Instagram |
| `ads_management` | **Criar e publicar campanhas** | Só se usar a área Criar |
| `pages_read_engagement` | Ler dados da página usada no anúncio | Só se usar a área Criar |

**6. Colar no CRM**
**Configurações → Integrações → Meta Ads** → cole o token → **Conectar Meta**.

**7. (Opcional) Assinar as chamadas**
Em `developers.facebook.com` → seu app → **Configurações → Básico** → **Chave secreta do app**
→ Supabase → **Edge Functions → Secrets** → `META_APP_SECRET`. Com isso, toda chamada ao Meta
vai assinada (`appsecret_proof`), proteção extra recomendada pelo próprio Meta.

### Como conferir que deu certo
- A tela mostra **"Conectado como ..."** e a conexão fica **Ativa** na lista.
- O campo do token fica **vazio de novo** (ele nunca mais aparece).
- **Clientes → (cliente) → Contas Meta Ads → Vincular conta** mostra as contas que o token
  enxerga.
- Botão **Conferir permissões**: lê `/me/permissions` e mostra o que está *Concedida*,
  *Recusada* ou *Não concedida*. É a forma mais segura de conferir.

### Quando refazer
- **Token do usuário do sistema não expira** por conta própria, mas pode ser **revogado**.
- Refaça quando: trocar de app, criar um usuário do sistema novo, revogar o token antigo, ou
  quando o Meta pedir acesso avançado.
- O botão **Gerar token novo** não substitui o antigo automaticamente: conecte o novo e só
  depois revogue o velho.

### Problemas comuns

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| "O token do Meta é inválido ou expirou" | Token colado errado ou revogado | Gere um novo e cole de novo |
| Conecta mas não aparece nenhuma conta | O usuário do sistema não tem nenhuma conta atribuída | Vá em **Atribuir ativos** e marque as contas |
| Aparece a conta mas sem Instagram | Faltam `pages_show_list` e `instagram_basic` | Gere token novo com as duas permissões |
| "app em modo de desenvolvimento" | O app ainda está em modo de desenvolvimento | Publique o app em `developers.facebook.com` |
| Falta `ads_management` e o Meta não deixa marcar | Precisa de **acesso avançado** com revisão do Meta | Ver [5.2](#52-meta-ads--quando-a-bm-do-cliente-exige-revisão) |

### Sobre Business Manager verificada

**Para as contas do seu próprio BM: não é preciso verificar a empresa.**

A verificação da empresa (Business Verification) e o App Review só são exigidos pelo Meta quando
se quer gerenciar contas que estão na **BM de outro** (tipicamente a BM do cliente). Ver
[5.2](#52-meta-ads--quando-a-bm-do-cliente-exige-revisão).

---

## 5.2 Meta Ads — quando a BM do cliente exige revisão

| Cenário | Precisa de Business Verification? | Precisa de App Review? |
|---|---|---|
| Contas na **BM da agência** | Não | Não (com `ads_read` + `business_management`) |
| Contas na **BM do cliente** | **O Meta pode exigir** | **O Meta pode exigir** (acesso avançado a `ads_management`) |

Na prática, para **ler** métricas de uma BM de cliente basta o usuário do sistema da agência ter
a conta atribuída. Para **criar e publicar** campanhas em BM de cliente, o Meta costuma exigir
acesso avançado — e é aí que entra a revisão.

**Como saber o que o seu token já tem:** botão **Conferir permissões** em
**Configurações → Integrações → Meta Ads**. Ele lê as permissões reais do token. Se
`ads_management` aparecer como *Não concedida* e o Meta não deixar marcar na tela de gerar
token, o caminho é o acesso avançado.

---

## 5.3 Google Ads — conectar a agência

### Para que serve
Ligar as contas do Google Ads, para ler campanhas, grupos, anúncios e métricas.

### Diferença em relação ao Meta
A conexão é por **OAuth** (login do Google), não por token colado. A pessoa clica em "Conectar"
e faz login.

### Pré-requisitos
- Um projeto no **Google Cloud**.
- Um **cliente OAuth** do tipo *Web application*.
- Um **developer token** do Google Ads (vem em `developers.google.com/google-ads/api/docs/access-levels`).
- Para alcançar contas de outra agência: **MCC** (conta administradora) com acesso às contas.

### Passo a passo

**1. Criar o projeto no Google Cloud**
`console.cloud.google.com` → criar projeto (**`backstage-flow`** já existe). Ative as APIs:
**Google Ads API**.

**2. Configurar a tela de consentimento OAuth**
**APIs e serviços → Tela de consentimento OAuth** → configure. Para uso interno, o tipo
**Interno** dispensa a verificação do Google (é o que o projeto usa).

**3. Criar o cliente OAuth**
**APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth → Aplicativo da Web**.

Adicione nas **URIs de redirecionamento autorizados**:

```
https://www.backstageflow.com.br/configuracoes/integracoes/google/callback
https://backstageflow.com.br/configuracoes/integracoes/google/callback
```

E nas **Origens JavaScript autorizadas**:

```
https://www.backstageflow.com.br
https://backstageflow.com.br
```

**4. Pegar o developer token**
Em `developers.google.com/google-ads/api/docs/access-levels` → solicitar acesso à API. O token
aparece na seção "Token de desenvolvedor". Ele é um identificador alfanumérico...`.

**5. Gravar os segredos no servidor**
Supabase → **Edge Functions → Secrets**:

| Nome | Valor |
|---|---|
| `GOOGLE_ADS_DEVELOPER_TOKEN` | O developer token |
| `GOOGLE_OAUTH_CLIENT_ID` | O ID do cliente OAuth |
| `GOOGLE_OAUTH_CLIENT_SECRET` | O segredo do cliente OAuth |

**6. Conectar no CRM**
**Configurações → Integrações → Google Ads** → **Conectar** → login do Google → escolher a
conta administradora (MCC) ou a conta direta.

### Como conferir
A tela **Google Ads** do menu passa a mostrar as contas. O limite é de **50 contas
acessíveis** consultadas por vez (`MAX_ACCESSIBLE_CUSTOMERS` no código) — acima disso, parte
fica de fora e vale Dividir a conexão em MCCs.

### Problemas comuns

| Sintoma | Causa | O que fazer |
|---|---|---|
| "redirect_uri_mismatch" | O URI de retorno não bate | Copie o URI **exatamente** como está na tela do Google |
| Erro de escopo `adwords` | A API do Google Ads não está ativada no projeto | Ative a **Google Ads API** |
| Nenhuma conta aparece | O MCC não tem contas, ou o developer token não tem acesso | Confira o MCC e o nível de acesso do token |
| Falha no servidor | Segredo faltando | Confirme os três `GOOGLE_*` nos Secrets |

> **Sem verificação do Google:** o projeto usa o tipo **Interno** na tela de consentimento. Se
> um dia o CRM for usado por pessoas de fora da organização, aí a verificação passa a ser
> exigida (ver `docs/etapa-35-campaign-builder/35.0-AUDITORIA.md`).

---

## 5.4 Google Sheets — Inteligência de Resultados

### Para que serve
Ler a planilha do **cliente** com os dados de perfil do consumidor (lojista, sacoleiro,
consumidor…) e cruzar com as campanhas do CRM.

### A planilha é a fonte
O CRM **não recalcula** nada dessa tela: ele lê a planilha e liga cada linha à campanha, ao
conjunto e ao anúncio pelos IDs. O nome da pessoa **não é guardado** — o contato fica em hash.

### Pré-requisitos
- Um projeto no Google Cloud (**`backstage-flow`**).
- A **Google Drive API** ativada.
- Uma **conta de serviço** com uma chave JSON.

### Passo a passo

**1. Ativar a Google Drive API**
`console.cloud.google.com` → projeto `backstage-flow` → **APIs e serviços → Biblioteca** →
**Google Drive API** → **Ativar**.

**2. Criar a conta de serviço**
**APIs e serviços → Contas de serviço** → **Criar conta de serviço** (sem papel, ou com
"Leitura"). Anote o e-mail: `crm-leitura@backstage-flow.iam.gserviceaccount.com`.

**3. Baixar a chave JSON**
Na conta de serviço → **Chaves** → **Adicionar chave** → **Criar chave JSON**. Baixe o
arquivo. **Nunca envie esse arquivo por chat.**

**4. Compartilhar a planilha do cliente**
No Google Drive, compartilhar a planilha principal com o e-mail da conta de serviço como
**Leitor**. (Se a pasta for compartilhada com o e-mail, todas as planilhas dentro dela também.)

**5. Colar no CRM**
**Configurações → Integrações → Google Sheets** → cole o JSON → **Salvar** → **Testar conexão**.

**6. Ligar a planilha ao cliente**
**Inteligência de Resultados** → escolher o cliente → conectar a planilha dele → **Atualizar
agora**. A leitura automática roda às **8h, 12h e 16h** (cron `sheets-read`).

### Como conferir
A aba **Qualidade dos dados** mostra se a planilha está bem formada: colunas reconhecidas,
campanhas que não vieram, contatos duplicados.

### Problemas comuns

| Sintoma | Causa | O que fazer |
|---|---|---|
| "Testar conexão" falha | JSON colado incompleto | Recoloque o arquivo inteiro |
| A planilha não aparece | Falta compartilhar com a conta de serviço | Compartilhe como Leitor |
| As campanhas não cruzam | A planilha não traz `utm_campaign` / IDs | Ver o `docs/etapa-39-inteligencia-de-resultados/39.6-PARAMETROS-DA-PLANILHA.md` — o padrão é `utm_campaign={{campaign.id}}` |

---

## 5.5 Google Agenda — reuniões

### Para que serve
Cada pessoa conecta o **próprio** Google Agenda para a tela de Reuniões.

> **Não existe uma agenda da empresa única.** Cada pessoa conecta a sua. Isso foi uma decisão
> do projeto (Etapa 46.0), e a pergunta "agenda da empresa ou de cada pessoa?" ainda está
> **em aberto** com o dono.

### Passo a passo

**1. Ativar a Calendar API**
`console.cloud.google.com` → projeto → **APIs e serviços → Biblioteca** → **Google Calendar
API** → **Ativar**.

**2. Ajustar o cliente OAuth**
No cliente OAuth do CRM, adicionar o escopo `calendar.events` e os URIs de redirecionamento:

```
https://www.backstageflow.com.br/google-agenda/retorno
https://backstageflow.com.br/google-agenda/retorno
```

Na tela de consentimento, marque o app como **Interno** (dispensa o vídeo de verificação).

**3. Conectar**
No CRM: **Reuniões → Google Agenda** → **Conectar** → login do Google → escolher a agenda.

### Problemas comuns
| Sintoma | Causa |
|---|---|
| Erro de `redirect_uri_mismatch` | Falta o URI `/google-agenda/retorno` no cliente OAuth |
| Erro `insufficient scope` | O escopo `calendar.events` não foi adicionado |
| Tela de consentimento pedindo verificação | Está em "Externo" — mude para **Interno** |

---

## 5.6 WhatsApp — três modos

O sistema suporta **três** formas de WhatsApp. Escolher errado custa caro: o modo não oficial
não tem a mesma estabilidade, e o oficial exige que a agência entre como **Tech Provider** do
Meta.

| Modo | O que é | Precisa de quê | Serve para |
|---|---|---|---|
| **A — Aplicativo comum** | O número do atendente já no WhatsApp, com um app (Baileys) mandando e recebendo por baixo | Servidor com chip | Clientes que não querem mexer no número |
| **B — API oficial (Meta Cloud)** | A conta oficial da empresa, via WhatsApp Business Platform | App no **Tech Provider** do Meta | Anúncio de WhatsApp, `business_messaging`, mensagens automáticas |
| **C — Gateway (Evolution API)** | Servidor próprio com a Evolution API, um chip por cliente | Servidor Docker + chip | Vários números, marcação de pessoas, envios em massa |

### Modo A — Aplicativo comum
1. **Contratar um servidor** (ver `docs/etapa-43-organizacao/44.1-SERVIDOR-PASSO-A-PASSO.md`).
2. Subir o servidor: `infra/whatsapp-evolution/` tem o `docker-compose.yml` pronto (Caddy +
   Evolution API + Postgres + Redis). Só as portas 80 e 443 ficam expostas.
3. No CRM: **Tracking → Sites → (site) → WhatsApp servidor** → colar o **endereço** do
   servidor e a **chave de acesso** (`wa_gateway_key` no Vault).
4. **Ter um chip separado** à mão para ler o QR Code na primeira conexão.
5. Ligar a trava e testar com um grupo seu.

> **Decisão em aberto:** como marcar as pessoas (@) no envio automático — guardar o
> identificador em tabela protegida (recomendado), achar pelo nome na hora, ou enviar sem
> marcar. Ver `docs/etapa-43-organizacao/44.1-SERVIDOR-PASSO-A-PASSO.md`.

### Modo B — API oficial (Meta Cloud)
1. **Colocar o app da agência no Tech Provider do Meta** (exige processo no Meta).
2. No CRM: **Configurações → Integrações → WhatsApp (oficial)** → cadastrar o
   `phone_number_id`, o `waba_id` e o **App Secret** da conta do WhatsApp Business.
3. No Meta, cadastrar o **webhook** da função `whatsapp-webhook`:
   ```
   https://<project>.supabase.co/functions/v1/whatsapp-webhook?c=<id da conexão>
   ```
4. Assinar no webhook os campos de mensagem **e** `smb_message_echoes` (as mensagens que o
   atendente manda).

> Sem esse modo, o Meta recebe a venda como "conversa", não como "anúncio de WhatsApp".

### Modo C — QR Code por cliente (servidor não oficial)
Para conectar o WhatsApp de **cada cliente** individualmente, sem chip dedicado:

1. **Publicar a função `wa-instance`**:
   ```powershell
   supabase functions deploy wa-instance --project-ref dkatllzkmlzpginuzvis
   ```
2. Em **Tracking → Sites → (site) → WhatsApp servidor** → **Conectar** → o CRM devolve o
   **QR Code** (ou o código de pareamento).
3. O cliente lê o QR Code com o celular dele.
4. O sistema confirma a conexão sozinho.

> **Estado atual:** a função `wa-instance` (fase A) **ainda não foi publicada** no painel do
> Supabase — está na [lista de pendências](07-PENDENCIAS.md). O primeiro teste real (Acollar)
> precisa do celular do cliente na mão.

### Conectar o app do Meta (a peça do "Tech Provider")
Este passo é comum aos modos B e ao rastreio por API oficial:

`docs/etapa-34-tracking/T4.2-WHATSAPP-COEXISTENCE.md`, seção 4 — passos prontos.

### Como o CRM conversa com o servidor
| Caminho | Quem chama | Autenticação |
|---|---|---|
| `wa-inbound` | O servidor do WhatsApp, a cada mensagem | Cabeçalho `x-webhook-key` com a chave da conexão |
| `wa-gateway` | O CRM, para mandar mensagem | Chave de acesso (`wa_gateway_key`) |
| `whatsapp-webhook` | O Meta, a cada mensagem recebida | Assinatura HMAC-SHA256 (app secret) |

---

## 5.7 Resend — e-mail

### Para que serve
Enviar o **e-mail semanal do relatório** do cliente e os **avisos do monitoramento**.

### Passo a passo
1. Criar conta em `resend.com` e um domínio.
2. Verificar o domínio (registro DNS).
3. Em `resend.com` → **API Keys** → **Create API Key** → copiar (`re_...`).
4. No CRM: **Configurações → Integrações → E-mail** → colar a chave → salvar.

### Situação
O e-mail semanal do cliente está **ligado** e já saiu. O que está em aberto é a **verificação do
domínio** e a **frase do resumo** editável por cliente (opcional).

---

## 5.8 Vercel e o domínio

### Para que serve
Publicar a interface do CRM.

### Situação atual
O site está no ar em `https://www.backstageflow.com.br` (projeto `web` na Vercel). O endereço
antigo (`web-ivory-three-49.vercel.app`) continua funcionando.

### Pendência
O **domínio próprio** (`backstageflow.com.br`) ainda não foi apontado. O passo a passo está em
`docs/DOMINIO.md`: dar entrada no Vercel, criar os registros DNS no Registro.br e ajustar a
**Site URL** e as **Redirect URLs** no Supabase Authentication (para o "esqueci a senha" voltar
para o endereço novo).

---

## 5.9 Anthropic — IA de vendas sugeridas

### Para que serve
A IA lê as conversas do WhatsApp do dia e **sugere** onde pode ter havido venda. Quem confirma é
o administrador, à mão.

### Passo a passo
1. Criar uma chave em `console.anthropic.com`.
2. No CRM: **Tracking → Vendas sugeridas** (só admin) → colar a chave → ligar a IA.

### Antes de ligar, do lado do cliente
- Ligar **"Guardar o texto por 2 dias para a IA"** no site do cliente — **só depois** de conferir
  que o contrato e a política de privacidade do cliente permitem. Texto sugerido:
  > *"as conversas de atendimento podem ser analisadas por inteligência artificial por até 2
  > dias para identificar vendas; ficam guardados apenas o motivo e o contato da sugestão"*
- Um **advogado revisar** a Política de Privacidade e o contrato com os clientes.

### Como funciona
A IA roda **uma vez por dia, às 3h de Brasília** (função `wa-ai`), sobre um buffer de 2 dias.
Ela **não marca nada sozinha**: produz uma sugestão que alguém decide.

---

## 5.10 Supabase — o próprio banco

### Os três painéis que você precisa conhecer

**1. SQL Editor** — para rodar migration à mão.
> **Armadilha conhecida:** `execute_sql` e `apply_migration` ficam esperando uma confirmação que
> nunca aparece (e dão *timeout*) quando o SQL tem `TRUNCATE`, `DELETE` ou `DROP`. Nesse caso,
> rode no SQL Editor do painel ou peça para o Claude executar.

**2. Edge Functions → Secrets** — para as variáveis de ambiente (tabela em 5.0).

**3. Vault** — os segredos do banco (`google_sheets_key`, `resend_api_key`, ...).

### Publicar uma Edge Function
```powershell
supabase functions deploy <nome-da-funcao> --project-ref dkatllzkmlzpginuzvis
```

Funções grandes (`sync`, `ad-accounts`) são o caso especial: colar o arquivo inteiro à mão era
arriscado, e por isso **o código no GitHub está mais novo do que o que está no ar**. É a
pendência nº 79.

### Aplicar uma migration
```powershell
supabase db push --project-ref dkatllzkmlzpginuzvis
```

### Avisos de segurança
Depois de aplicar migrations, rodar os **avisos de segurança do Supabase**
(`get_advisors`) e conferir o resultado.

---

## 5.11 MCP — servidor de leitura para o Claude

### Para que serve
Permite que o Claude Code leia os dados do CRM (só leitura) por um **OAuth Server do
Supabase**, para responder perguntas sobre os dados.

### Passo a passo
1. No Supabase: **MCP Server** → criar o servidor OAuth.
2. Apontar a URL pública: `MCP_PUBLIC_URL` nos Secrets da função `mcp`.
3. No Claude Code: configurar o servidor MCP e fazer o login OAuth.

### Situação
O código está pronto e publicado; falta o dono **ligar o OAuth Server do Supabase** e conectar
o Claude Code. O log das chamadas fica em `mcp_call_log` (com prazo).

---

## 5.12 Resumo: o que precisa estar ligado para o CRM funcionar

| Serviço | Essencial? | Sem ele |
|---|---|---|
| **Supabase** | Sim | Nada funciona |
| **Meta Ads** | Sim (é o foco) | Sem contas do Facebook e Instagram |
| **Google Ads** | Sim | Sem contas do Google |
| **Resend** | Recomendado | Sem e-mail semanal nem avisos |
| **Google Sheets** | Opcional | Sem a Inteligência de Resultados |
| **Google Agenda** | Opcional | Sem reuniões sincronizadas |
| **WhatsApp** | Opcional | Sem conversas, vendas e envios |
| **Anthropic** | Opcional | Sem sugestão de vendas pela IA |
| **Vercel** | Sim | O site não fica no ar |

---

**Anterior:** [Capítulo 4 — Arquitetura técnica](04-ARQUITETURA-TECNICA.md) ·
**Próximo:** [Capítulo 6 — Dados, privacidade e segurança](06-DADOS-PRIVACIDADE-SEGURANCA.md)
