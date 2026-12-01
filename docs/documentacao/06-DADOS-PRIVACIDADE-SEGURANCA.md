# 6. Dados, privacidade e segurança

> O que o sistema guarda, por quanto tempo, quem vê e quais são os limites. Este é o capítulo
> mais importante para quem assina contrato com cliente.

## 6.1 O princípio: Privacy by design

A decisão de privacidade não é tomada na hora de guardar o dado — ela é tomada **antes**, na
hora de capturá-lo. As três regras:

1. **O dado pessoal é hasheado no navegador do visitante**, antes de sair da máquina dele.
2. **O servidor nunca recebe o dado em claro** quando o dado é de contato.
3. **A URL é sanitizada** no servidor: só sobrevivem os parâmetros de campanha.

## 6.2 O tracking e os dados pessoais

### O que o `t.js` faz com os dados de contato

O formulário do site do cliente tem nome, e-mail e telefone. Antes de enviar qualquer coisa, o
script **hasheia** cada valor com SHA-256, no navegador. O servidor recebe só o hash.

```
Visitante preenche o formulário
   │
   ├─ SHA-256 no navegador (o texto em claro nunca sai da máquina do visitante)
   │
   ▼
POST /functions/v1/track  { ..., ud: { em: "<hash>", ph: "<hash>" } }
   │
   ▼
Banco guarda o HASH. O e-mail e o telefone em claro nunca são gravados.
```

**Consequência:** o CRM não consegue mostrar "joão@exemplo.com" — ele mostra o hash. Isso é
proposital: mesmo um vazamento do banco não expõe os dados de contato dos visitantes.

### O que a URL perde

O servidor monta o `page_path` keeping **só** os parâmetros de campanha:

```
https://site.com/produto?utm_source=meta&fbclid=abc&email=joao@x.com#top
                            ↓
https://site.com/produto?utm_source=meta&fbclid=abc
```

Some: o e-mail que estava na query string, o fragmento (`#top`) e qualquer parâmetro
personalizado. Fica: UTM, click ID e ID de anúncio.

### O consentimento (LGPD)

Três modos, configurados por site:

| Modo | Comportamento |
|---|---|
| `nao_exigir` | Os eventos vão direto. `consent_status` = "nao_exigido" |
| `aguardar_consentimento` | Os eventos ficam **na fila do navegador** (até 20) até a pessoa consentir |

- O cookie `_bfc` guarda a escolha ("1" consentiu, "0" recusou), por 1 ano.
- Ao consentir, a fila inteira é enviada e o **Pixel do Meta** é inicializado.
- Ao recusar, a fila é apagada.
- A **versão do consentimento** (`cv`) vai junto, para provar qual aviso foi aceito.
- O modo "aguardar" é o que o `t.js` faz por padrão.

## 6.3 O WhatsApp e as conversas

Esta é a parte mais delicada, porque envolve **terceiros** (o cliente e o contato final).

### A regra

> **O texto da conversa não é guardado por padrão.**

Só é guardado quando, **no site do cliente**, o administrador ou o gestor liga **"Guardar as
conversas"** e **confirma o aviso de privacidade**. Decisão do dono em **08/11/2026** (T5.7).

Quando ligado:

| O que é guardado | Por quanto tempo | Quem lê |
|---|---|---|
| Telefone completo, nome e texto | **Sem prazo** — só o administrador apaga | Admin, gestor e Account Manager do cliente |
| Mensagens de **grupo** | **Nunca** | — |
| O texto em log, histórico, relatório ou MCP | **Nunca**, em nenhuma hipótese | — |

### As três formas do WhatsApp e o que cada uma guarda

| Forma | O que o CRM recebe | Guarda a conversa? |
|---|---|---|
| Aplicativo comum / gateway (Evolution API) | Texto, número, mídia | Só se o "Guardar as conversas" estiver ligado |
| API oficial (Meta Cloud) | Texto, número, `ctwa_clid` | Idem |
| Anúncio de WhatsApp | `ctwa_clid` (liga a venda ao anúncio) | Idem |

### O código de rastreio (`ref. K7Q2M9`)

Quando alguém clica no botão de WhatsApp do site, o `t.js` gera um código de 6 caracteres e o
coloca no texto da mensagem: `(ref. K7Q2M9)`. Quando a pessoa envia a mensagem, o CRM lê o código
e liga a conversa ao clique — e assim ao anúncio e à campanha.

**Se a pessoa não enviar o código:** o contato **não** é criado automaticamente. O clique fica
registrado, mas a origem se separa do contato. É uma escolha consciente: sem o código, não há
como saber com certeza quem é a pessoa.

## 6.4 A Inteligência de Resultados e a planilha do cliente

Aqui a **planilha do cliente é a fonte declarada**. O CRM lê e guarda o necessário:

| Campo | Como é guardado |
|---|---|
| Nome da pessoa | **Não é guardado** |
| Número | **Em hash** |
| Perfil (lojista, sacoleiro…) | Guardado |
| Campanha, conjunto, anúncio | Guardado por ID |

A tela mostra **só os números da planilha** — sem leads, mensagens, investimento ou custo do
gerenciador (decisão de 21/10/2026). O banco ainda calcula alguns desses valores, mas nada os
usa.

## 6.5 Os leads comerciais da Central

Ao contrário do tracking, o lead comercial tem **contato legível** (a agência precisa falar
com a pessoa). É protegido por RLS: só **Comercial** e **admin** leem, e **nunca** vai para log,
histórico ou relatório.

## 6.6 A matriz de quem vê o quê

| Dado | Admin | Gestor | Operador | Visualizador | Equipe | Vendedor | Cliente |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| Contas de anúncio | ✔ | ✔ | ✔ | ✔ | — | — | — |
| Clientes | Todos | Liberados | Liberados | Liberados | — | — | — |
| Tracking (visitas, origens) | ✔ | ✔ | ✔ | ✔ | — | — | — |
| Conversas do WhatsApp | ✔ | ✔ | — | — | — | — | — |
| Vendas sugeridas pela IA | ✔ | ✔ | ✔ | ✔ | Só os seus clientes | — | — |
| Leads comerciais da Central | ✔ | — | — | — | — | — | — |
| Logs | Todos | Só sincronizações | — | — | — | — | — |
| Portal do cliente | — | — | — | — | — | — | Só a própria empresa |

## 6.7 Segurança

### Credenciais
- **Nunca** no código, em log, ou no chat.
- Vivem no **Vault do Supabase** (criptografado) ou nos **Secrets** das Edge Functions.
- Depois de salvo, **nem a tela nem o administrador** conseguem ler de novo.
- `npm run check:secrets` **precisa passar antes de todo commit** — é o que garante isso.
- O e-mail do dono fica só em `private.app_settings` (banco), nunca no código.

### O login
- Senhas e sessões cuidadas pelo **Supabase Authentication**.
- **Pendências de segurança** que o dono ainda precisa ativar:
  - [ ] Desligar cadastro aberto (só administradores criam usuários)
  - [ ] Ligar a proteção contra senhas vazadas
  - [ ] Ligar a verificação em duas etapas (MFA)

### As Functions
- `verify_jwt = true` por padrão; as públicas usam segredo próprio.
- O webhook do WhatsApp valida **HMAC-SHA256**.
- O OAuth do Google usa **token de estado anti-CSRF**.
- As chamadas ao Meta são assinadas com `appsecret_proof` quando o `META_APP_SECRET` existe.
- **Rate limit** por container e por IP na ingestão de eventos (o IP é guardado **hasheado**, com
  sal do dia).

### O MCP
É **só leitura**, com `mcp_call_log` guardando quem chamou o quê (com prazo).

### O repositório
> **Pendência:** o repositório GitHub ainda está **público** (em 27/09/2026). Teste: abrir
> `github.com/andertrx/Backstage-Flow` numa aba anônima — tem que dar 404.

## 6.8 O que o CRM nunca faz

- **Não inventa número.** Sem dado da API, a tela mostra "Informação não disponível pela API".
- **Não apaga histórico.** Arquiva, cancela, marca.
- **Não soma BRL com USD.** Cada moeda fica separada.
- **Não mostra limite de gasto como saldo.** "Disponível" é sempre dinheiro real.
- **Não publica campanha rodando.** Tudo sai **PAUSADO**.
- **Não mostra botão que não funciona.**
- **Não manda o Lead duas vezes.** O Pixel do cliente e o CAPI compartilham o mesmo `event_id`,
  e o Meta deduplica.
- **Não expõe dado de um cliente para outro.** O alcance é aplicado no banco.

---

**Anterior:** [Capítulo 5 — Conectar os serviços externos](05-INTEGRACOES.md) ·
**Próximo:** [Capítulo 7 — Pendências em aberto](07-PENDENCIAS.md)
