# 3. Papéis e permissões

> Fonte: `packages/shared/src/constants/permissions.ts` e
> `apps/web/src/components/layout/navigation.ts`.

## 3.1 Como a segurança funciona

Três camadas, nesta ordem:

1. **A interface esconde o que a pessoa não pode fazer.** É convenience, não segurança.
2. **As Edge Functions conferem o papel** antes de executar. Exigem JWT válido
   (`verify_jwt`) ou um segredo interno.
3. **As regras RLS do banco filtram cada consulta.** É esta camada que impede o vazamento:
   o mesmo papel, no mesmo registro, vê ou não conforme a regra.

> **Regra inegociável:** RLS ligado em **todas** as tabelas. As funções públicas são finas e
> chamam funções `private.*_impl` (security definer), que conferem a permissão de verdade.

## 3.2 Os sete papéis

| Papel | Quem é |
|---|---|
| `admin` | O dono da agência |
| `gestor` | O gestor de tráfego |
| `operador` | O analista que executa |
| `visualizador` | Quem só acompanha |
| `equipe` | Equipe do cliente (Account Manager) |
| `vendedor` | Equipe de vendas do cliente |
| `cliente` | O cliente final (acesso pelo portal) |

## 3.3 Matriz de permissões

| Permissão | admin | gestor | operador | visualizador | equipe | vendedor | cliente |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `users.manage` | ✔ | | | | | | |
| `settings.manage` | ✔ | | | | | | |
| `accounts.connect` | ✔ | | | | | | |
| `monitor.admin` | ✔ | | | | | | |
| `monitor.rules` | ✔ | ✔ | | | | | |
| `clients.view` | ✔ | ✔ | ✔ | ✔ | | | |
| `clients.edit` | ✔ | ✔ | | | | | |
| `sync.run` | ✔ | ✔ | ✔ | | | | |
| `alerts.manage` | ✔ | ✔ | ✔ | | | | |
| `reports.generate` | ✔ | ✔ | ✔ | | | | |
| `logs.view` | ✔ | ✔ | | | | | |
| `internal.view` | ✔ | ✔ | ✔ | ✔ | | | |
| `tracking.view` | ✔ | ✔ | ✔ | ✔ | | | |
| `tracking.manage` | ✔ | ✔ | | | | | |
| `tracking.whatsapp` | ✔ | ✔ | ✔ | | | | |
| `tracking.suggestions` | ✔ | ✔ | ✔ | ✔ | ✔ | | |
| `monitor.view` | ✔ | ✔ | ✔ | ✔ | | | |
| `monitor.handle` | ✔ | ✔ | ✔ | | | | |
| `results.view` | ✔ | ✔ | ✔ | ✔ | | | |
| `results.manage` | ✔ | ✔ | | | | | |
| `contacts.view` | ✔ | ✔ | ✔ | ✔ | | ✔ | |
| `contacts.mark` | ✔ | ✔ | ✔ | | | ✔ | |
| `contacts.setup` | ✔ | ✔ | | | | | |
| `ads.builder` | ✔ | ✔ | ✔ | | | | |

**Resumo:** o admin tem todas as 24. O cliente **não tem nenhuma** — o acesso dele é pelo
portal, que é um caminho separado.

## 3.4 O que cada permissão libera (em português simples)

| Permissão | O que libera |
|---|---|
| `internal.view` | Ver o painel interno (Dashboard completo, contas, campanhas, alertas e sincronização) |
| `clients.view` | Ver a lista de clientes |
| `clients.edit` | Cadastrar e editar clientes e vincular contas de anúncio |
| `accounts.connect` | Conectar e desconectar o Meta Ads e o Google Ads |
| `sync.run` | Sincronizar agora |
| `alerts.manage` | Tratar alertas (marcar como visto, resolver, verificar agora) |
| `reports.generate` | Gerar relatórios (CSV, Excel e PDF) |
| `logs.view` | Ver os logs (o gestor vê só as sincronizações) |
| `users.manage` | Criar usuários e mudar papéis e acessos |
| `settings.manage` | Abrir as Configurações |
| `tracking.view` | Ver o Tracking (visitas, origens e eventos dos sites dos clientes) |
| `tracking.manage` | Configurar o Tracking (containers, domínios autorizados e código de instalação) |
| `tracking.suggestions` | Ver e decidir as vendas sugeridas pela IA (o banco só mostra as dos clientes de que a pessoa é Account Manager, gestor ou administrador) |
| `tracking.whatsapp` | Marcar conversas do WhatsApp como Lead ou Venda (pelo código de rastreio) |
| `monitor.view` | Ver o Monitoramento de Desempenho (variações, alertas de desempenho e histórico) |
| `monitor.handle` | Tratar alertas de desempenho (atribuir, comentar, registrar providência, resolver, virar tarefa) |
| `monitor.rules` | Gerenciar as regras e os limites do monitoramento (as que valem para todos: só o administrador) |
| `monitor.admin` | Administrar o Monitoramento (regras globais e notificações de outras pessoas) |
| `results.view` | Ver a Inteligência de Resultados (perfis comerciais por campanha, conjunto e anúncio, vindos da planilha do cliente) |
| `results.manage` | Conectar e configurar a planilha do Google Sheets de cada cliente (colunas e regras dos perfis) |
| `contacts.view` | Ver os contatos dos clientes (de onde veio, perfil, etapa e vendas) |
| `contacts.mark` | Marcar contatos: perfil (Lojista...), etapa e venda — o que vai ao Meta |
| `contacts.setup` | Configurar os perfis e as etapas dos contatos de cada cliente (e o que vai ao Meta) |
| `ads.builder` | Usar a área Criar (rascunhos de campanha e esteira de criativos) |

## 3.5 Quem enxerga quais clientes

Este é o ponto que mais importa na prática: **o papel define o alcance, não só o que aparece
na tela**.

| Papel | Alcance |
|---|---|
| admin | Todos os clientes |
| gestor | Só os clientes liberados para ele |
| operador | Só os clientes liberados para ele |
| visualizador | Só os clientes liberados para ele |
| equipe | Nenhum pelos módulos de anúncios; na Central, só o necessário para as tarefas; e as vendas sugeridas pela IA dos clientes em que é Account Manager |
| vendedor | Só os contatos dos clientes liberados para ele (nada mais do CRM) |
| cliente | Só a própria empresa, sem informações internas |

**"Liberar para ele"** é feito na tela Central → Equipe, por pessoa. A regra é gravada no banco
e aplicada nas consultas — trocar de papel no CRM não abre a lista de clientes de outra pessoa.

## 3.6 As permissões da Central de Operações

São **separadas** das permissões acima, conferidas por pessoa no banco:

| Permissão | O que libera |
|---|---|
| `ops.access` | Entrar na Central (e ver Notificações e Reuniões) |
| `ops.dashboard.view` | Ver o Painel operacional |
| `ops.commercial` | Ver e usar o Comercial |
| `ops.envios` | Ver e configurar os Envios semanais |

O **admin** tem todas. Cliente e vendedor nunca têm.

## 3.7 O menu por papel

A tela **Configurações → Papéis e permissões** mostra, para cada papel, exatamente o que
aparece no menu. A regra é:

- `hiddenFor` — papéis que **nunca** veem o item (Dashboard e Vendas sugeridas, por exemplo).
- `permission` — permissão do CRM que abre o item.
- `opsPermission` — permissão da Central que abre o item.
- `anySettingsTab` — aparece Configurações se a pessoa abrir pelo menos uma das abas.

**A ordem do menu nunca muda.** É uma regra do produto e existe um teste
(`architecture.test.ts`) que trava a ordem — se alguém mexer, o teste falha.

---

**Anterior:** [Capítulo 2 — Mapa do sistema](02-MAPA-DO-SISTEMA.md) ·
**Próximo:** [Capítulo 4 — Arquitetura técnica](04-ARQUITETURA-TECNICA.md)
