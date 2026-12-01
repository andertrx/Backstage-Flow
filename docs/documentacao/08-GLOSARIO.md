# 8. Glossário

> As palavras do negócio, do jeito que o sistema as usa. Quando a tela e a documentação dizem
> coisas diferentes, **a tela tem razão** — o vocabulário de quem usa o dia a dia é o que vale.

## 8.1 A agência e o cliente

| Termo | O que é |
|---|---|
| **Cliente** | A empresa que contracted a agência. Tem ficha, contrato, sites, contas e histórico |
| **Conta de anúncio** | A conta que gasta dinheiro na plataforma (Meta ou Google) |
| **BM** | Business Manager do Meta. O agrupador de contas de anúncio do Facebook/Instagram |
| **MCC** | Conta administradora do Google Ads. O agrupador equivalente |
| **Página** | A página do Facebook do cliente (no Meta, é onde fica o Instagram) |
| **Perfil do Instagram** | O Instagram Business ligado à conta |
| **Pixel** | O conjunto de dados que recebe as conversões do site do cliente |
| **API de Conversões (CAPI)** | O envio das conversões pelo servidor, em vez do navegador |
| **Sincronização** | Trazer os números da plataforma para o banco do CRM |
| **Snapshot** | Foto do estado da conta num dia (saldo, orçamento, status) |

## 8.2 Anúncios

| Termo | O que é |
|---|---|
| **Campanha** | O maior nível: agrupa conjuntos com a mesma meta |
| **Conjunto de anúncios** | O nível onde o Meta otimiza. No Google: **grupo de anúncios** |
| **Anúncio** | O criativo com o destino (o link) |
| **Criativo** | A peça em si: vídeo, imagem, texto. No CRM, pode ter vários por anúncio |
| **Posicionamento** | Onde o anúncio aparece (Feed, Stories, Reels, Busca…) |
| **Público** | Quem o anúncio quer alcançar (padrão, personalizado, semelhante) |
| **Meta de otimização** | O que a plataforma tenta maximizar (cliques, conversões, valor) |
| **Impressão** | Vezes que o anúncio apareceu |
| **Alcance** | Pessoas únicas que viram (só o Meta e o Google Ads não mostram) |
| **Frequência** | Impressões ÷ alcance. Alta frequência = cansaço |
| **CTR** | Taxa de clique: cliques ÷ impressões |
| **CPC** | Custo por clique |
| **CPM** | Custo por mil impressões |
| **CPA** | Custo por aquisição (conversão) |
| **ROAS** | Retorno sobre o investimento: receita ÷ gasto |
| **Lead** | Conversão gerada (formulário, mensagem, compra). É um **evento**, não uma pessoa |
| **Conversão** | Ação do visitante que o sistema conta. No Google Ads, o resultado principal |

## 8.3 Dinheiro

| Termo | O que é |
|---|---|
| **Saldo** | Dinheiro real disponível na conta (pré-pago). É o termo do Meta |
| **Orçamento** | O limite de investimento da conta no Google Ads |
| **Disponível** | O saldo que dá para gastar agora. **Nunca** é o limite do cartão |
| **Limite de gastos** | teto de gasto. **Não é saldo** |
| **Entrega** | O gasto real do dia, que o Meta informa depois |
| **Cartão** | Forma de pagamento. Conta no cartão = R$ 0,00 de saldo |
| **PIX / boleto** | Pré-pago. O saldo vem do Meta ou é informado no CRM |
| **Micros** | A unidade que o banco usa: 1 real = 1.000.000 micros |

## 8.4 Tracking e origem

| Termo | O que é |
|---|---|
| **Container** | O site do cliente dentro do tracking. Tem o código de instalação, os domínios autorizados e o prazo de guarda |
| **Visitor** | O visitante identificado pelo cookie `_bft` (1 ano) |
| **Session** | A navegação. Expira em 30 minutos de inatividade |
| **Evento** | Uma ação registrada: visita, clique, envio de formulário, compra |
| **event_id** | O identificador único do evento. O mesmo no navegador e no servidor — é o que permite o Meta deduplicar |
| **Origem / Touchpoint** | O primeiro (ou último) ponto de contato do visitante. É o que liga a venda ao anúncio |
| **UTM** | Os parâmetros que o adicioneur coloca no link: `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term` |
| **Click ID** | O identificador da clica: `fbclid`, `gclid`, `msclkid`, `ttclid` |
| **Canal** | A classificação da origem: meta, google, tiktok, whatsapp, orgânica, direto… |
| **Evidência** | O quanto a classificação é confiável: **confirmada**, **provável** ou **desconhecida** |
| **Pago** | Se a origem é announcement pago. `null` quando não dá para saber |
| **Consentimento** | A autorização (LGPD). O site pode exigir que a pessoa aceite antes de medir |
| **Código de rastreio** | O `(ref. K7Q2M9)` que vai na mensagem do WhatsApp e liga a conversa ao clique |

## 8.5 Contatos e vendas

| Termo | O que é |
|---|---|
| **Contato** | Uma **pessoa**. Sempre tem telefone (em hash). Nasce de 4 formas: automático (lead), código de rastreio, webhook de venda ou cadastro manual |
| **Lead** | Um **evento** de conversão. Pode existir sem pessoa identificável |
| **Perfil** | O tipo comercial da pessoa: Lojista, Sacoleiro, Consumidor |
| **Etapa** | Onde a pessoa está: aberta, qualificada, venda… |
| **Venda** | Conversão registrada, com o valor tirado da própria mensagem |
| **Rastreio do contato** | A ficha que mostra de onde veio a pessoa e tudo o que ela fez |
| **Account Manager** | Quem responde pelo cliente. Vê as vendas sugeridas pela IA **dele** |
| **IA de vendas** | Roda uma vez por dia e **sugere** onde pode ter havido venda. Quem confirma é uma pessoa |
| **Frase-gatilho** | Texto que o atendente manda no WhatsApp para o CRM marcar. É o mecanismo do T4.1 |

## 8.6 Operação

| Termo | O que é |
|---|---|
| **Tarefa** | Compromisso da operação, com responsável, prazo e subtarefa |
| **Recorrência** | Tarefa que se repete em ciclo |
| **Central de Operações** | O módulo de operação: tarefas, clientes, equipe, onboarding, comercial |
| **Onboarding** | A ficha de entrada do cliente novo |
| **Funil comercial** | Negociação → Proposta Enviada → Contrato Pago → Perdido |
| **Envio semanal** | Mensagem em massa para grupos do WhatsApp, com aprovação |
| **Alerta** | Aviso do sistema (queda de resultado, conta desativada, erro de sincronização) |
| **Regra de alerta** | Quando o alerta dispara, com que frequência e para quem |
| **Vazamento de resultado** | O relatório do cliente, com os números do período |

## 8.7 Outros termos

| Termo | O que é |
|---|---|
| **Edge Function** | Função do servidor (Deno) que roda no Supabase |
| **RLS** | Row Level Security — as regras do banco que decidem quem enxerga o quê |
| **Vault** | Cofre do Supabase onde os segredos ficam criptografados |
| **Migration** | Arquivo SQL versionado que muda o banco |
| **Cron** | Tarefa agendada do banco |
| **Adapter** | O código que traduz uma plataforma para o formato do CRM. Um por plataforma |
| **Catálogo de plataformas** | A lista única que define nome, caminho, indicadores e capacidades de cada plataforma |
| **t.js** | O script de tracking que o cliente instala no site dele |
| **MCP** | Servidor que expõe os dados do CRM (só leitura) para o Claude Code |
| **Supabase** | Banco, login, arquivos e servidor do projeto |
| **Vercel** | Onde a interface fica publicada |
