# Prompt interno — manter a documentação do CRM em dia

> **Onde fica a documentação:** `docs/documentacao/` (9 capítulos em Markdown) e o PDF em
> `docs/documentacao/Backstage-Flow-Documentacao.pdf`.
> **Este arquivo** é o procedimento. Ele vale para toda sessão futura que receber o pedido
> "atualiza a documentação do CRM".

---

## O objetivo

**Acrescentar as mudanças, não refazer do zero.**

A documentação já existe e está boa. O trabalho de cada atualização é:

1. **descobrir o que mudou** no CRM desde a última atualização;
2. **reconferir** o que ainda vale (alguma parte pode ter ficado desatualizada sem ter mudado);
3. **corrigir só o que precisa**, preservando o texto que continua válido;
4. **regerar o PDF**.

> **Não reescrever um capítulo do zero** porque ele "precisa de atualização". Reescrever
> apaga detalhes que ainda estão certos e faz o documento oscilar entre versões. Editar é
> mais barato e mais seguro.

---

## Passo 1 — Descobrir o que mudou

Rode o detector de mudanças (ele já sabe onde olhar):

```bash
node scripts/doc-mudancas.mjs
```

Ele mostra, desde o último commit que tocou `docs/documentacao/`:

- os commits do código;
- as migrations novas;
- as Edge Functions novas ou alteradas;
- as pastas novas em `apps/web/src/features/` (telas novas);
- as linhas alteradas nos arquivos que a documentação usa como fonte
  (menu, permissões, catálogo de plataformas, código das integrações, cron, migração de limpeza);
- os itens de pendência que entraram e saíram.

Se o script não rodar (ambiente novo), o equivalente manual é:

```bash
git log --oneline <último commit de docs>..HEAD
git diff --name-status <último commit de docs>..HEAD -- supabase/migrations/ supabase/functions/ apps/web/src/features/ apps/web/src/components/layout/navigation.ts packages/shared/src/
```

E, para achar o último commit de documentação:

```bash
git log -1 --format=%H -- docs/documentacao/
```

---

## Passo 2 — Reconferir o que ainda vale

Mesmo sem mudança aparente, **um número pode ter ficado errado**. Antes de editar, confira
com o código os dados que a documentação afirma:

| Afirmação da documentação | Onde conferir |
|---|---|
| Nº de telas do menu, ordem e agrupamento | `apps/web/src/components/layout/navigation.ts` |
| Papéis, permissões e o que cada uma libera | `packages/shared/src/constants/permissions.ts` |
| Quem enxerga quais clientes | `ROLE_SCOPE`, no mesmo arquivo |
| Plataformas, indicadores e capacidades | `packages/shared/src/platforms/catalog.ts` |
| Nº de tabelas | `grep -rhoE "create table (if not exists )?public\.[a-z_]+" supabase/migrations/ \| sort -u \| wc -l` |
| Nº de Edge Functions | `ls supabase/functions/ \| grep -v deno` |
| Agendadores (cron) | `grep -rhoE "cron\.schedule\('[^']+'" supabase/migrations/ \| sort -u` |
| Prazos de guarda | `supabase/migrations/20261120130000_tracking_limpeza_diaria.sql` e `20261127182033_limpeza_fila_e_log_do_meta.sql` |
| Permissões do Meta exigidas | `supabase/functions/_shared/platforms/meta/permissions.ts` e `apps/web/src/features/integrations/MetaIntegrationCard.tsx` |
| Escopos e segredos do Google | `supabase/functions/_shared/platforms/google/config.ts` |
| Segredos do Vault | `grep -rhoE "name = '[a-z_0-9]+'" supabase/migrations/ \| sort -u` |
| Regra de hash e retenção do tracking | `supabase/functions/_shared/capi/` e as migrations do tracking |

---

## Passo 3 — Atualizar só o que mudou

Este é o mapa **capítulo → o que revalidar**. Alteração em um item só mexe no capítulo indicado.

| Se mudou… | Atualize |
|---|---|
| Item novo no menu, tela renomeada ou reordenada | **2 — Mapa do sistema** |
| Permissão nova, papel novo, regra de alcance | **3 — Papéis e permissões** |
| Tabela nova, coluna nova, regra do banco | **4 — Arquitetura técnica** |
| Função nova do servidor, cron novo | **4 — Arquitetura técnica** |
| Mudança de prazo de guarda | **4** (tabela de prazos) e **6** |
| Painel externo mudou, credencial nova, passo novo | **5 — Conectar os serviços externos** |
| Dado pessoal novo, regra de consentimento, segredo novo | **6 — Dados, privacidade e segurança** |
| Pendência nova ou resolvida | **7 — Pendências em aberto** |
| Palavra nova do negócio | **8 — Glossário** |
| Visão do produto, stack, número geral | **1 — Visão geral** |

### O que fazer em cada caso

**Mudança pequena** (uma tela, uma permissão, uma função) → edite só as linhas afetadas.

**Mudança estrutural** (menu reorganizado, tabela trocada, integração reescrita) → reescreva
**apenas a seção** afetada do capítulo, não o capítulo inteiro.

**Item de pendência resolvido** → apague a linha da tabela do capítulo 7. Se a pendência era
importante o bastante para o leitor, deixe uma frase do que ficou pronto.

**Pendência nova** → adicione a linha na tabela do bloco temático certo, com **quem resolve**
(Ander / Claude / Decisão) e **por que importa**.

### Regras de escrita (valem sempre)

1. **Português simples**, na voz do projeto. O leitor é o dono, que não é programador.
2. **Nunca inventar.** Se não deu para conferir no código, escrever "a confirmar no painel"
   ou "Informação não disponível" — nunca estimar.
3. **Toda tabela nova é explicada:** nome, para quê, campos principais, ligações, índices e
   **por quanto tempo é guardada**.
4. **Nenhuma credencial real.** Só o *nome* do segredo e o *onde colar*.
5. **Indicar a origem** quando um número é de fora do código (ex.: "68 itens em
   `docs/PENDENCIAS.md`").
6. **Manter os links entre capítulos** funcionando ao reorganizar seções.
7. **Manter a ordem dos capítulos** (00 a 08). O script do PDF depende dela.

---

## Passo 4 — Conferir

Antes de regerar o PDF:

```bash
npm run typecheck            # o código de documentation não é TS, mas confirma que nada quebrou
npm run check:secrets        # regra do projeto: precisa passar antes de todo commit
```

E uma varredura de digitação nos capítulos alterados (palavra colada, acento perdido):

```bash
node scripts/doc-mudancas.mjs --checar-texto
```

---

## Passo 5 — Regerar o PDF

```bash
node scripts/gerar-pdf-documentacao.mjs
```

Ele lê `docs/documentacao/*.md` na ordem da lista `ORDEM` do próprio script, monta o HTML de
livro (capa, sumário, capítulos) e imprime o PDF com o Playwright.

- Se entrar um capítulo novo, **acrescente-o na lista `ORDEM`** do script e crie o
  `RESUMOS` (a descrição que aparece no sumário) e o `TITULOS_SUMARIO` se o título for
  diferente do `h1`.
- Confira a primeira página e a primeira página de cada capítulo novo.

---

## Passo 6 — Entregar

- Commit em português, dizendo **o que mudou na documentação** (não o que mudou no código).
- `git push` na branch de trabalho.
- Atualizar a data no topo da capa (`CAPA.data` no script) e no cabeçalho dos capítulos que
  tiverem sido mexidos.
- Relatório curto no final: o que foi acrescentado, o que foi corrigido, o que ficou de fora
  e por quê. Terminar com **"Aguardo o Pode avançar."**

---

## Regra de ouro

> A documentação existe para ser **mantida**. Cada atualização é um **remendo bem feito**, não
> uma página nova. Se um capítulo inteiro mudou de forma, isso é sinal de que muita coisa no
> CRM mudou — aí vale contar isso no relatório, porque é informação importante para o dono.

---

## Prompts prontos

**"Atualiza a documentação do CRM"** → siga este arquivo do começo ao fim.

**"O que mudou desde a última atualização?"** → rode `node scripts/doc-mudancas.mjs` e resuma.

**"Regera o PDF"** → rode `node scripts/gerar-pdf-documentacao.mjs` (sem mexer nos capítulos).

**"Atualiza só o capítulo 5"** → siga o Passo 2 só para o capítulo 5 (a tabela do Passo 2
diz o que conferir), edite, regere o PDF e entregue.
