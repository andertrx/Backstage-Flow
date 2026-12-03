#!/usr/bin/env node
/**
 * Gera o PDF de apresentação do Backstage Flow (deck 16:9).
 *
 * É diferente da documentação técnica: aqui o CRM é apresentado — o que faz,
 * como é feito, como se conecta e onde está. Formato de slides, pronto para
 * mostrar a cliente, parceiro ou equipe nova.
 *
 * Uso:  node scripts/gerar-pdf-apresentacao.mjs
 * Sai:  docs/documentacao/Backstage-Flow-Apresentacao.pdf
 */
import { writeFile, mkdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIR = join(RAIZ, "docs", "documentacao");
const SAIDA = join(DIR, "Backstage-Flow-Apresentacao.pdf");
const HTML_TEMP = join(DIR, ".apresentacao.html");

const DATA = "03/12/2026";

/* ------------------------------------------------------------------ */
/* Pendências lidas do arquivo (número nunca desatualiza)              */
/* ------------------------------------------------------------------ */
const TEMAS = [
  { rotulo: "Publicação e infraestrutura", re: /Auditoria de 20\/11|Publicação do servidor|Domínio|GitHub|Servidor MCP/ },
  { rotulo: "Tracking e Meta", re: /^Tracking/ },
  { rotulo: "WhatsApp", re: /WhatsApp/ },
  { rotulo: "Central e operação", re: /Central|Envios semanais|Marcar pessoas|Subtarefas|cliente sem gastar|Limpeza dos dados/ },
  { rotulo: "Resultados e planilhas", re: /Inteligência de Resultados|Planilhas/ },
  { rotulo: "Segurança e login", re: /Segurança do login/ },
  { rotulo: "Monitoramento", re: /Monitoramento/ },
  { rotulo: "Criador de campanhas", re: /Campaign Builder|Criador de campanhas/ },
];

/**
 * Contos os itens abertos em docs/PENDENCIAS.md e agrupa por tema.
 * A primeira regra que casa com o título da seção leva o item.
 *
 * `excecoes` vem antes: alguns itens moram numa seção de uma fase, mas
 * tratam de outro assunto — sem isso o número do slide mente.
 */
const EXCECOES = [
  { frase: "código de rastreio no catálogo Tabelo", tema: "Tracking e Meta" },
  { frase: "primeira venda sem valor", tema: "Tracking e Meta" },
  { frase: "6 possíveis vendas", tema: "Tracking e Meta" },
];

async function lerPendencias() {
  const texto = await readFile(join(RAIZ, "docs", "PENDENCIAS.md"), "utf8");
  const contagem = new Map(TEMAS.map((t) => [t.rotulo, 0]));
  let secao = "";
  let total = 0;
  for (const linha of texto.split("\n")) {
    if (/^##\s+/.test(linha)) secao = linha.replace(/^##\s+/, "");
    else if (/^- \[ \]/.test(linha)) {
      total += 1;
      const excecao = EXCECOES.find((e) => linha.includes(e.frase));
      const tema = excecao
        ? TEMAS.find((t) => t.rotulo === excecao.tema)
        : TEMAS.find((t) => t.re.test(secao));
      if (tema) contagem.set(tema.rotulo, contagem.get(tema.rotulo) + 1);
    }
  }
  return { total, itens: TEMAS.map((t) => ({ rotulo: t.rotulo, n: contagem.get(t.rotulo) })) };
}

const PENDENCIAS = await lerPendencias();

/* ------------------------------------------------------------------ */
/* Blocos reutilizáveis                                               */
/* ------------------------------------------------------------------ */

const capa = () => `
  <section class="slide capa">
    <div class="capa-fundo"></div>
    <div class="capa-conteudo">
      <div class="marca"><span class="traço"></span>CRM DA AGÊNCIA DE TRÁFEGO PAGO</div>
      <h1>Backstage<span>Flow</span></h1>
      <p class="sub">Meta Ads, Google Ads, operação, tracking e o resultado —<br>tudo ligado pela origem, num sistema só.</p>
      <div class="capa-tags">
        <span>138 tabelas</span><span>25 Edge Functions</span><span>23 telas</span><span>23 agendadores</span>
      </div>
    </div>
    <div class="capa-pe">
      <div><em>Versão</em><strong>03/12/2026</strong></div>
      <div class="dir"><em>Site</em><strong>www.backstageflow.com.br</strong></div>
    </div>
  </section>`;

const slide = (num, titulo, subtitulo, corpo, opcoes = {}) => `
  <section class="slide ${opcoes.classe || ""}">
    <header class="topo">
      <div class="topo-marca">Backstage <em>Flow</em></div>
      <div class="topo-titulo">${titulo}</div>
    </header>
    ${subtitulo ? `<div class="subtitulo">${subtitulo}</div>` : ""}
    <div class="corpo">${corpo}</div>
    <footer class="rodape">
      <span>${opcoes.rodape || "Documentação do CRM"}</span>
      <span class="num">${String(num).padStart(2, "0")}</span>
    </footer>
  </section>`;

const CSS = `
  @page { size: 1280px 720px; margin: 0; }

  * { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --tinta:       #0f1729;
    --tinta-2:     #1e293b;
    --media:       #475569;
    --fraca:      #7c8ba1;
    --linha:       #e2e8f0;
    --suave:       #f6f8fc;
    --marca:       #2563eb;
    --marca-700:   #1d4ed8;
    --marca-900:   #1e3a8a;
    --marca-50:    #eff6ff;
    --marca-100:   #dbeafe;
    --verde:       #059669;
    --verde-50:    #ecfdf5;
    --ambar:       #b45309;
    --ambar-50:    #fffbeb;
    --branco:      #ffffff;
  }

  body {
    font-family: "Inter", "Segoe UI", -apple-system, "Helvetica Neue", Arial, sans-serif;
    color: var(--tinta);
    background: #cbd5e1;
    font-size: 15px;
    line-height: 1.5;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .slide {
    position: relative;
    width: 1280px; height: 720px;
    overflow: hidden;
    background: var(--branco);
    page-break-after: always;
    break-after: page;
    display: flex; flex-direction: column;
  }
  .slide:last-child { page-break-after: auto; break-after: auto; }

  /* ---------- Capa ---------- */
  .capa { background: var(--marca-900); color: var(--branco); justify-content: space-between; }
  .capa-fundo {
    position: absolute; inset: 0;
    background:
      radial-gradient(900px 620px at 88% -18%, rgba(59,130,246,.55) 0%, rgba(59,130,246,0) 62%),
      radial-gradient(700px 520px at 4% 112%, rgba(14,165,233,.38) 0%, rgba(14,165,233,0) 60%),
      linear-gradient(160deg, #14213f 0%, #1e3a8a 52%, #1d4ed8 100%);
  }
  .capa-conteudo { position: relative; padding: 78px 82px 0; }
  .marca {
    display: flex; align-items: center; gap: 12px;
    font-size: 12px; font-weight: 700; letter-spacing: .19em; color: #93c5fd;
  }
  .traço { display: block; width: 34px; height: 3px; border-radius: 2px; background: #60a5fa; }
  .capa h1 {
    font-size: 96px; line-height: .96; letter-spacing: -.045em; font-weight: 800;
    margin: 44px 0 0;
  }
  .capa h1 span { color: #93c5fd; }
  .capa .sub {
    font-size: 23px; line-height: 1.5; color: #dbeafe; font-weight: 400; margin-top: 30px; max-width: 760px;
  }
  .capa-tags { display: flex; gap: 10px; margin-top: 44px; flex-wrap: wrap; }
  .capa-tags span {
    font-size: 13px; font-weight: 600; color: #bfdbfe;
    border: 1px solid rgba(147,197,253,.42); border-radius: 999px; padding: 7px 16px;
    background: rgba(255,255,255,.06);
  }
  .capa-pe {
    position: relative; display: flex; justify-content: space-between; align-items: flex-end;
    padding: 0 82px 56px;
  }
  .capa-pe > div { display: flex; flex-direction: column; gap: 3px; }
  .capa-pe .dir { text-align: right; }
  .capa-pe em {
    font-style: normal; font-size: 11px; letter-spacing: .16em; text-transform: uppercase;
    color: #7dd3fc; font-weight: 700;
  }
  .capa-pe strong { font-size: 18px; font-weight: 600; color: var(--branco); }

  /* ---------- Estrutura dos slides ---------- */
  .topo {
    display: flex; align-items: baseline; gap: 20px;
    padding: 40px 64px 0;
  }
  .topo-marca {
    font-size: 13px; font-weight: 800; letter-spacing: -.01em; color: var(--marca);
    white-space: nowrap;
  }
  .topo-marca em { font-style: normal; font-weight: 400; color: var(--fraca); }
  .topo-titulo {
    font-size: 15px; font-weight: 600; color: var(--fraca);
    padding-left: 20px; border-left: 1px solid var(--linha);
  }
  .subtitulo {
    padding: 10px 64px 0;
    font-size: 31px; line-height: 1.22; letter-spacing: -.028em; font-weight: 760; color: var(--tinta);
    max-width: 1080px;
  }
  .corpo { flex: 1; padding: 26px 64px 0; min-height: 0; }
  .rodape {
    position: absolute; left: 64px; right: 64px; bottom: 26px;
    display: flex; justify-content: space-between; align-items: center;
    font-size: 11px; letter-spacing: .1em; text-transform: uppercase; font-weight: 700; color: #a3aec0;
    border-top: 1px solid var(--linha); padding-top: 12px;
  }
  .rodape .num { font-variant-numeric: tabular-nums; color: var(--marca); }

  /* ---------- Blocos de conteúdo ---------- */
  .grade { display: grid; gap: 16px; }
  .g2 { grid-template-columns: repeat(2, 1fr); }
  .g3 { grid-template-columns: repeat(3, 1fr); }
  .g4 { grid-template-columns: repeat(4, 1fr); }
  .g5 { grid-template-columns: repeat(5, 1fr); }

  .card {
    border: 1px solid var(--linha); border-radius: 12px; padding: 20px 22px;
    background: var(--branco);
  }
  .card h3 { font-size: 17px; font-weight: 700; letter-spacing: -.015em; margin-bottom: 7px; }
  .card p { font-size: 14px; color: var(--media); line-height: 1.5; }
  .card .num {
    display: inline-flex; align-items: center; justify-content: center;
    width: 30px; height: 30px; border-radius: 8px; background: var(--marca-50); color: var(--marca-700);
    font-weight: 800; font-size: 14px; margin-bottom: 12px;
  }
  .card.escuro { background: var(--tinta); border-color: var(--tinta); color: var(--branco); }
  .card.escuro h3 { color: var(--branco); }
  .card.escuro p { color: #94a3b8; }
  .card.escuro .num { background: rgba(96,165,250,.16); color: #93c5fd; }
  .card.destaque { background: var(--marca-50); border-color: var(--marca-100); }
  .card.destaque p { color: var(--marca-900); }

  .lista { display: flex; flex-direction: column; gap: 11px; }
  .lista li {
    list-style: none; font-size: 15px; color: var(--media);
    padding-left: 26px; position: relative; line-height: 1.45;
  }
  .lista li::before {
    content: ""; position: absolute; left: 4px; top: 8px;
    width: 7px; height: 7px; border-radius: 50%; background: var(--marca);
  }
  .lista li b { color: var(--tinta); font-weight: 650; }

  .pilha { display: flex; flex-direction: column; gap: 12px; }
  .linha {
    display: flex; align-items: center; gap: 16px;
    border: 1px solid var(--linha); border-radius: 10px; padding: 14px 18px; background: var(--branco);
  }
  .linha .et {
    flex: 0 0 auto; min-width: 116px; font-size: 13px; font-weight: 750; color: var(--marca-700);
    letter-spacing: -.01em;
  }
  .linha .ds { font-size: 14px; color: var(--media); }

  .pill {
    display: inline-block; font-size: 12px; font-weight: 700; border-radius: 999px;
    padding: 4px 11px; letter-spacing: .01em;
  }
  .pill.ok   { background: var(--verde-50); color: var(--verde); }
  .pill.av   { background: var(--ambar-50); color: var(--ambar); }
  .pill.info { background: var(--marca-50); color: var(--marca-700); }

  .tabela { width: 100%; border-collapse: collapse; font-size: 14px; }
  .tabela th {
    text-align: left; font-size: 12px; letter-spacing: .07em; text-transform: uppercase;
    font-weight: 750; color: var(--fraca); padding: 0 14px 9px 0; border-bottom: 2px solid var(--tinta);
  }
  .tabela td { padding: 11px 14px 11px 0; border-bottom: 1px solid var(--linha); color: var(--media); }
  .tabela td:first-child { font-weight: 650; color: var(--tinta); }
  .tabela tr:last-child td { border-bottom: none; }

  .metrica { text-align: left; }
  .metrica .n {
    font-size: 46px; font-weight: 800; letter-spacing: -.04em; color: var(--marca-700); line-height: 1;
  }
  .metrica .r { font-size: 13px; color: var(--fraca); margin-top: 7px; line-height: 1.4; }

  .fluxo { display: flex; align-items: stretch; gap: 0; }
  .fluxo .etapa {
    flex: 1; border: 1px solid var(--linha); border-radius: 10px; padding: 16px 16px;
    background: var(--branco); position: relative;
  }
  .fluxo .etapa .tit { font-size: 14px; font-weight: 700; color: var(--tinta); margin-bottom: 5px; }
  .fluxo .etapa .txt { font-size: 12.5px; color: var(--media); line-height: 1.45; }
  .fluxo .seta {
    flex: 0 0 34px; display: flex; align-items: center; justify-content: center;
    color: #cbd5e1; font-size: 22px; font-weight: 300;
  }

  .arquitetura {
    background: var(--tinta); border-radius: 14px; padding: 22px 24px; color: var(--branco);
  }
  .arquitetura .camada {
    border-radius: 9px; padding: 14px 18px; margin-bottom: 9px;
  }
  .arquitetura .camada:last-child { margin-bottom: 0; }
  .arquitetura .camada .t { font-size: 15px; font-weight: 700; }
  .arquitetura .camada .d { font-size: 13px; opacity: .78; margin-top: 3px; }
  .arquitetura .camada .tags { margin-top: 9px; display: flex; gap: 6px; flex-wrap: wrap; }
  .arquitetura .camada .tags span {
    font-size: 11.5px; font-weight: 600; padding: 3px 9px; border-radius: 5px;
    background: rgba(255,255,255,.1); color: #cbd5e1;
  }
  .camada.c1 { background: #2563eb; }
  .camada.c2 { background: #1e3a8a; }
  .camada.c3 { background: #172554; }
  .camada.c4 { background: rgba(148,163,184,.09); border: 1px solid rgba(148,163,184,.3); }

  .nota {
    border-left: 3px solid var(--marca); background: var(--marca-50);
    padding: 13px 18px; border-radius: 0 8px 8px 0; font-size: 14px; color: var(--marca-900);
  }
  .nota b { font-weight: 700; }

  .rotulo {
    font-size: 12px; letter-spacing: .08em; text-transform: uppercase;
    font-weight: 750; color: var(--fraca);
  }
  .temas { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .tema {
    display: flex; align-items: center; gap: 11px;
    border: 1px solid var(--linha); border-radius: 10px; padding: 12px 15px; background: var(--branco);
  }
  .tema .q {
    font-size: 24px; font-weight: 800; letter-spacing: -.035em;
    color: var(--marca-700); font-variant-numeric: tabular-nums; line-height: 1;
  }
  .tema .t { font-size: 13px; color: var(--media); line-height: 1.3; }

  .citacao {
    border-left: 3px solid var(--marca); padding: 6px 0 6px 22px;
    font-size: 20px; line-height: 1.45; color: var(--tinta); font-weight: 500; letter-spacing: -.015em;
  }
  .citacao span { display: block; font-size: 13px; color: var(--fraca); margin-top: 10px; font-weight: 600; }

  .grade-modulos { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }
  .grupo-mod {
    border: 1px solid var(--linha); border-radius: 12px; overflow: hidden; background: var(--branco);
  }
  .grupo-mod .cab {
    padding: 11px 14px; font-size: 13px; font-weight: 750; color: var(--branco); background: var(--marca);
  }
  .grupo-mod:nth-child(2) .cab { background: #0891b2; }
  .grupo-mod:nth-child(3) .cab { background: #7c3aed; }
  .grupo-mod:nth-child(4) .cab { background: #059669; }
  .grupo-mod:nth-child(5) .cab { background: var(--tinta-2); }
  .grupo-mod ul { list-style: none; padding: 10px 14px 14px; }
  .grupo-mod li {
    font-size: 13px; color: var(--media); padding: 4.5px 0; display: flex; align-items: center; gap: 8px;
  }
  .grupo-mod li::before { content: ""; width: 4px; height: 4px; border-radius: 50%; background: #cbd5e1; flex: 0 0 auto; }
`;

/* ------------------------------------------------------------------ */
/* Os slides                                                          */
/* ------------------------------------------------------------------ */

const SLIDES = [];

/* 1 — Capa */
SLIDES.push(capa());

/* 2 — O problema */
SLIDES.push(slide(
  2,
  "O problema",
  "A agência de tráfego vive de cinco ferramentas que não se conversam.",
  `<div class="grade g5">
     <div class="card"><div class="num">1</div><h3>Gerenciador de anúncios</h3><p>Meta e Google dizem o gasto. Não dizem de onde veio a venda.</p></div>
     <div class="card"><div class="num">2</div><h3>Planilha</h3><p>Guarda o resultado do cliente. Fica separada do anúncio que o produziu.</p></div>
     <div class="card"><div class="num">3</div><h3>WhatsApp</h3><p>A conversa acontece. A origem da conversa se perde no meio.</p></div>
     <div class="card"><div class="num">4</div><h3>CRM</h3><p>Guarda o cliente e o histórico. Mas o resultado não volta para o anúncio.</p></div>
     <div class="card"><div class="num">5</div><h3>Tarefa</h3><p>Onboarding, reunião e follow-up vivem na cabeça de alguém.</p></div>
   </div>
   <div class="nota" style="margin-top:22px">
     <b>O custo:</b> ninguém consegue responder com confiança "qual campanha vale o dinheiro?" — porque a venda e o anúncio nunca foram ligados.
   </div>`,
  { rodape: "O problema" },
));

/* 3 — A solução */
SLIDES.push(slide(
  3,
  "A solução",
  "O Backstage Flow junta as cinco em um só sistema, ligado pela origem.",
  `<div class="grade g3">
     <div class="card destaque"><div class="num">1</div><h3>Performance</h3><p>Gasto, alcance, resultado e custo por campanha, conjunto e anúncio — das duas plataformas.</p></div>
     <div class="card destaque"><div class="num">2</div><h3>Relacionamento</h3><p>Ficha do cliente, contrato, onboarding, reunião, funil comercial e o que foi prometido.</p></div>
     <div class="card destaque"><div class="num">3</div><h3>Operação</h3><p>Tarefas, subtarefas, recorrências, equipe e avisos de aprovação, sem depender de memória.</p></div>
     <div class="card"><div class="num">4</div><h3>Origem</h3><p>Do clique no anúncio até a venda, cada passo fica gravado e ligado.</p></div>
     <div class="card"><div class="num">5</div><h3>Resultado</h3><p>O perfil de quem comprou, lido da planilha do cliente e cruzado com a campanha.</p></div>
     <div class="card escuro"><div class="num">6</div><h3>Privacidade por padrão</h3><p>Dado de contato do visitante é hasheado no navegador. A URL é sanitizada no servidor.</p></div>
   </div>`,
  { rodape: "A solução" },
));

/* 4 — O diferencial: a origem */
SLIDES.push(slide(
  4,
  "O diferencial",
  "A origem é a espinha dorsal: ela atravessa o sistema inteiro.",
  `<div class="fluxo" style="margin-bottom:20px">
     <div class="etapa"><div class="tit">Anúncio</div><div class="txt">O clique carrega a UTM e o click ID do anúncio.</div></div>
     <div class="seta">→</div>
     <div class="etapa"><div class="tit">Site do cliente</div><div class="txt">O script registra a visita e classifica o canal.</div></div>
     <div class="seta">→</div>
     <div class="etapa"><div class="tit">Contato</div><div class="txt">Formulário, WhatsApp ou sistema de vendas. Tudo com hash.</div></div>
     <div class="seta">→</div>
     <div class="etapa"><div class="tit">Venda</div><div class="txt">O CRM marca a venda e sabe de qual campanha veio.</div></div>
     <div class="seta">→</div>
     <div class="etapa"><div class="tit">Meta</div><div class="txt">A conversão volta para o anúncio, pela API de Conversões.</div></div>
   </div>
   <div class="grade g2">
     <div class="card"><h3>O que isso permite</h3>
       <ul class="lista" style="margin-top:10px">
         <li><b>Custo por cliente</b>, não só por lead</li>
         <li><b>Campanhas que valem o dinheiro</b> — comparadas com a mesma régua</li>
         <li><b>Conversões devolvidas ao Meta</b>, para ele otimizar melhor</li>
       </ul>
     </div>
     <div class="card"><h3>Como o dado é protegido</h3>
       <ul class="lista" style="margin-top:10px">
         <li>E-mail e telefone <b>hasheados no navegador</b> — o servidor nunca recebe o texto</li>
         <li>URL <b>sanitizada</b>: só sobrevivem UTM, click ID e ID de anúncio</li>
         <li>Conversa do WhatsApp <b>não é guardada</b> por padrão</li>
       </ul>
     </div>
   </div>
   <div class="nota" style="margin-top:20px">
     <b>O código de rastreio do WhatsApp:</b> ao clicar no botão de WhatsApp, o site gera um código de 6 caracteres e o coloca na mensagem — <b>(ref. K7Q2M9)</b>. Quando a pessoa envia, o CRM lê o código e liga a conversa ao clique, ao anúncio e à campanha. Sem o código, o contato não nasce: o clique fica registrado, mas a origem se separa.
   </div>`,
  { rodape: "O diferencial" },
));

/* 5 — Panorama dos módulos */
SLIDES.push(slide(
  5,
  "Panorama",
  "23 telas, em cinco grupos. A ordem é fixa e cada papel vê o que pode usar.",
  `<div class="grade-modulos">
     <div class="grupo-mod">
       <div class="cab">Visão geral</div>
       <ul><li>Dashboard</li><li>Clientes</li><li>Contas de anúncio</li></ul>
     </div>
     <div class="grupo-mod">
       <div class="cab">Operações</div>
       <ul><li>Painel operacional</li><li>Central de Operações</li><li>Reuniões</li><li>Onboarding</li><li>Comercial</li><li>Contatos</li><li>Envios semanais</li><li>Notificações</li><li>Vendas sugeridas</li></ul>
     </div>
     <div class="grupo-mod">
       <div class="cab">Anúncios</div>
       <ul><li>Meta Ads</li><li>Google Ads</li><li>Campanhas</li><li>Criativos ativos</li><li>Criar</li></ul>
     </div>
     <div class="grupo-mod">
       <div class="cab">Análise</div>
       <ul><li>Relatórios</li><li>Monitoramento</li><li>Resultados</li><li>Alertas</li><li>Tracking</li></ul>
     </div>
     <div class="grupo-mod">
       <div class="cab">Sistema</div>
       <ul><li>Configurações</li></ul>
     </div>
   </div>
   <div class="grade g4" style="margin-top:22px">
     <div class="card"><div class="metrica"><div class="n">23</div><div class="r">telas no menu</div></div></div>
     <div class="card"><div class="metrica"><div class="n">7</div><div class="r">papéis com escopo próprio</div></div></div>
     <div class="card"><div class="metrica"><div class="n">24</div><div class="r">permissões do CRM, mais 4 da Central</div></div></div>
     <div class="card"><div class="metrica"><div class="n">5</div><div class="r">grupos no menu</div></div></div>
   </div>`,
  { rodape: "Panorama" },
));

/* 6 — Como funciona: arquitetura */
SLIDES.push(slide(
  6,
  "Como está construído",
  "Três camadas, com a segurança no banco — não na interface.",
  `<div class="grade" style="grid-template-columns: 1.35fr 1fr; gap:26px">
     <div class="arquitetura">
       <div class="camada c1">
         <div class="t">Interface</div>
         <div class="d">React 19 · TypeScript · Vite · Tailwind · hospedada na Vercel</div>
         <div class="tags"><span>23 telas</span><span>TanStack Query</span><span>testes de navegador</span></div>
       </div>
       <div class="camada c2">
         <div class="t">Edge Functions</div>
         <div class="d">Deno no Supabase — cada serviço externo tem uma função</div>
         <div class="tags"><span>25 funções</span><span>segredos no Vault</span><span>23 agendadores</span></div>
       </div>
       <div class="camada c3">
         <div class="t">Banco</div>
         <div class="d">Postgres com RLS ligado em todas as tabelas</div>
         <div class="tags"><span>138 tabelas</span><span>funções security definer</span><span>partições mensais</span></div>
       </div>
       <div class="camada c4">
         <div class="t">APIs oficiais</div>
         <div class="d">Meta Marketing API v26 · Google Ads API · Resend · Sheets · Agenda · WhatsApp</div>
       </div>
     </div>
     <div class="pilha">
       <div class="card"><h3>Só API oficial</h3><p>Nenhum número vem de ler tela. Se a API não devolve, a tela mostra "não disponível" — nunca uma estimativa.</p></div>
       <div class="card"><h3>A segurança é do banco</h3><p>A interface esconde o que não pode. A Edge Function confere o papel. O RLS filtra cada consulta.</p></div>
       <div class="card"><h3>Nada é apagado</h3><p>Arquiva, cancela, marca. O histórico de mudanças é permanente.</p></div>
     </div>
   </div>`,
  { rodape: "Arquitetura" },
));

/* 7 — Papéis */
SLIDES.push(slide(
  7,
  "Papéis e permissões",
  "Sete papéis, com um alcance de clientes definido no banco — não na tela.",
  `<div class="grade g2" style="gap:26px">
     <div>
       <table class="tabela">
         <thead><tr><th>Papel</th><th>Alcance</th></tr></thead>
         <tbody>
           <tr><td>Administrador</td><td>Todos os clientes</td></tr>
           <tr><td>Gestor</td><td>Só os clientes liberados para ele</td></tr>
           <tr><td>Operador</td><td>Só os clientes liberados para ele</td></tr>
           <tr><td>Visualizador</td><td>Só os clientes liberados para ele</td></tr>
           <tr><td>Equipe</td><td>Vendas sugeridas dos clientes dele</td></tr>
           <tr><td>Vendedor</td><td>Só os contatos dos clientes liberados</td></tr>
           <tr><td>Cliente</td><td>Só a própria empresa, pelo portal</td></tr>
         </tbody>
       </table>
     </div>
     <div class="pilha">
       <div class="nota"><b>A regra que importa:</b> trocar de papel no CRM <b>não</b> abre a lista de clientes de outra pessoa. A restrição é gravada no banco e aplicada em toda consulta.</div>
       <div class="card"><h3>Permissões da Central de Operações</h3><p>São separadas das permissões do CRM e conferidas por pessoa. O administrador tem todas; cliente e vendedor nunca têm.</p></div>
       <div class="card"><h3>Portal do cliente</h3><p>Um caminho separado, com link secreto por cliente. O cliente não vê nenhuma informação interna do CRM.</p></div>
     </div>
   </div>`,
  { rodape: "Papéis e permissões" },
));

/* 8 — Integrações */
SLIDES.push(slide(
  8,
  "Integrações",
  "Onze serviços externos, cada um com o passo a passo documentado.",
  `<div class="grade g4" style="gap:13px">
     <div class="card"><h3>Supabase</h3><p>Banco, login, Vault, funções e agendadores. A base de tudo.</p></div>
     <div class="card"><h3>Meta Ads</h3><p>Marketing API v26, API de Conversões e WhatsApp Business Platform.</p></div>
     <div class="card"><h3>Google Ads</h3><p>OAuth, MCC e a API de anúncios. Alcance por conta administradora.</p></div>
     <div class="card"><h3>Google Cloud</h3><p>Projeto, cliente OAuth, Calendar API e Drive API.</p></div>
     <div class="card"><h3>Google Sheets</h3><p>Lê a planilha do cliente — a fonte declarada do perfil de resultado.</p></div>
     <div class="card"><h3>Google Agenda</h3><p>Cada pessoa conecta a própria agenda.</p></div>
     <div class="card"><h3>WhatsApp</h3><p>Três modos: aplicativo comum, API oficial e servidor próprio por QR Code.</p></div>
     <div class="card"><h3>Resend</h3><p>E-mail semanal do relatório e avisos do monitoramento.</p></div>
     <div class="card"><h3>Vercel</h3><p>Publica a interface e hospeda o domínio.</p></div>
     <div class="card"><h3>Anthropic</h3><p>IA que sugere onde pode ter havido venda, a partir das conversas.</p></div>
     <div class="card"><h3>MCP</h3><p>Servidor de só leitura para consultar o CRM pelo Claude Code.</p></div>
     <div class="card escuro"><h3>Nenhum segredo no código</h3><p>Credencial vai para o campo do CRM ou para o Vault. Nunca para o chat, arquivo ou Git.</p></div>
   </div>`,
  { rodape: "Integrações" },
));

/* 9 — Dados e privacidade */
SLIDES.push(slide(
  9,
  "Dados e privacidade",
  "A decisão de privacidade é tomada antes de capturar, não depois de guardar.",
  `<div class="grade g3">
     <div class="card"><h3>O que é guardado</h3>
       <ul class="lista" style="margin-top:10px">
         <li><b>Hash</b> de e-mail, telefone e nome do visitante</li>
         <li>Origem: UTM, click ID, ID de anúncio</li>
         <li>Número de visitas, sessões e eventos</li>
         <li>Perfil comercial, vindo da planilha do cliente</li>
       </ul>
     </div>
     <div class="card"><h3>Por quanto tempo</h3>
       <ul class="lista" style="margin-top:10px">
         <li><b>90 a 730 dias</b> de evento, por site, escolhido pelo dono</li>
         <li>Fila do CAPI: 30 a 90 dias</li>
         <li>Origem: <b>permanente</b> — é ela que liga a venda ao anúncio</li>
         <li>Conversa de WhatsApp: só se o dono ligar e avisar</li>
       </ul>
     </div>
     <div class="card"><h3>O que o CRM nunca faz</h3>
       <ul class="lista" style="margin-top:10px">
         <li>Inventar número que a API não deu</li>
         <li>Apagar histórico</li>
         <li>Somar real com dólar</li>
         <li>Mostrar limite de gasto como saldo</li>
         <li>Publicar campanha rodando</li>
         <li>Entregar o lead duas vezes ao Meta</li>
       </ul>
     </div>
   </div>
   <div class="nota" style="margin-top:20px">
     <b>Consentimento (LGPD):</b> no modo "aguardar", os eventos ficam na fila do navegador até a pessoa aceitar. Recusou, a fila é apagada. O Pixel do Meta só é carregado depois do consentimento.
   </div>`,
  { rodape: "Dados e privacidade" },
));

/* 10 — Números */
SLIDES.push(slide(
  10,
  "O sistema em números",
  "Medido no código e no banco em 03/12/2026.",
  `<div class="grade g4">
     <div class="card"><div class="metrica"><div class="n">138</div><div class="r">tabelas no banco, com RLS em todas</div></div></div>
     <div class="card"><div class="metrica"><div class="n">25</div><div class="r">Edge Functions</div></div></div>
     <div class="card"><div class="metrica"><div class="n">23</div><div class="r">agendadores automáticos</div></div></div>
     <div class="card"><div class="metrica"><div class="n">23</div><div class="r">telas no menu</div></div></div>
   </div>
   <div class="grade g4" style="margin-top:16px">
     <div class="card"><div class="metrica"><div class="n">49</div><div class="r">etapas documentadas</div></div></div>
     <div class="card"><div class="metrica"><div class="n">557</div><div class="r">testes de unidade passando</div></div></div>
     <div class="card"><div class="metrica"><div class="n">~120</div><div class="r">arquivos de teste de navegador</div></div></div>
     <div class="card"><div class="metrica"><div class="n">56</div><div class="r">páginas de documentação</div></div></div>
   </div>
   <div class="grade g2" style="margin-top:20px">
     <div class="card"><h3>Qualidade verificada</h3><p>Tipos, lint, testes de unidade, testes das Edge Functions e varredura de segredos passam antes de todo commit.</p></div>
     <div class="card"><h3>Cobertura</h3><p>Testes de navegador por módulo, testes SQL no banco real com transação desfeita, e testes das funções do servidor.</p></div>
   </div>`,
  { rodape: "Números do sistema" },
));

/* 11 — Estado atual */
const faixaTemas = PENDENCIAS.itens
  .map((t) => `<div class="tema"><div class="q">${t.n}</div><div class="t">${t.rotulo}</div></div>`)
  .join("");

SLIDES.push(slide(
  11,
  "Onde está",
  "O que já está no ar, o que está pronto e o que depende de terceiros.",
  `<div class="grade g3">
     <div class="card"><h3><span class="pill ok">No ar</span></h3>
       <ul class="lista" style="margin-top:12px">
         <li>Interface completa e publicada</li>
         <li>Meta Ads e Google Ads conectados e lendo</li>
         <li>Dashboard, campanhas, relatórios, alertas</li>
         <li>Central de Operações e Monitoramento</li>
         <li>Tracking, vendas sugeridas e IA</li>
       </ul>
     </div>
     <div class="card"><h3><span class="pill info">Pronto no código</span></h3>
       <ul class="lista" style="margin-top:12px">
         <li>Função <b>capi-sender</b> (envio ao Meta)</li>
         <li>Função <b>wa-instance</b> (QR Code do cliente)</li>
         <li>Quatro migrations do tracking</li>
         <li>Função <b>meta-builder</b> v16 (criativos ativos)</li>
         <li>Servidor MCP e integração com o Sheets</li>
       </ul>
     </div>
     <div class="card"><h3><span class="pill av">Depende de terceiros</span></h3>
       <ul class="lista" style="margin-top:12px">
         <li>Publicação das funções e das migrations</li>
         <li>Chave do Google e do Resend</li>
         <li>Servidor de WhatsApp contratado</li>
         <li>Conta oficial no Tech Provider do Meta</li>
         <li>Advogado revisar contrato e privacidade</li>
       </ul>
     </div>
   </div>
   <div style="margin-top:26px" class="rotulo">${PENDENCIAS.total} itens em aberto, por tema</div>
   <div class="temas" style="margin-top:11px">${faixaTemas}</div>`,
  { rodape: "Estado atual" },
));

/* 12 — Encerramento */
SLIDES.push(slide(
  12,
  "Próximos passos",
  `${PENDENCIAS.total} itens em aberto, ordenados pelo que destrava mais.`,
  `<div class="grade g4" style="gap:14px">
     <div class="card"><div class="num">1</div><h3>Publicar</h3><p>As funções e as migrations que estão prontas. Some com o descompasso entre o GitHub e a produção.</p></div>
     <div class="card"><div class="num">2</div><h3>Proteger</h3><p>Repositório privado, verificação em duas etapas e desligar o cadastro aberto.</p></div>
     <div class="card"><div class="num">3</div><h3>Conectar</h3><p>Google Ads pela metade do produto de anúncios que ainda falta.</p></div>
     <div class="card"><div class="num">4</div><h3>Fechar o piloto</h3><p>Um cliente real, com o script instalado e a primeira venda atribuída de ponta a ponta.</p></div>
   </div>
   <div style="margin-top:30px" class="citacao">
     "O ponto central do produto é a origem: um lead que veio de um anúncio do Meta tem que continuar ligado ao anúncio que o trouxe, mesmo depois de virar venda."
     <span>Princípio que guia o Backstage Flow</span>
   </div>
   <div class="grade g2" style="margin-top:26px">
     <div class="card escuro"><h3>Documentação completa</h3><p>56 páginas com o passo a passo de cada integração, a arquitetura e as pendências. <b style="color:#93c5fd">docs/documentacao/Backstage-Flow-Documentacao.pdf</b></p></div>
     <div class="card"><h3>No ar</h3><p><b>www.backstageflow.com.br</b><br>Supabase: banco, autenticação e servidor · Vercel: interface</p></div>
   </div>`,
  { rodape: "Próximos passos" },
));

/* ------------------------------------------------------------------ */

async function main() {
  await mkdir(DIR, { recursive: true });

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>Backstage Flow — apresentação</title>
<style>${CSS}</style>
</head>
<body>
${SLIDES.join("\n")}
</body>
</html>`;

  await writeFile(HTML_TEMP, html, "utf8");
  console.log(`HTML montado: ${HTML_TEMP} (${SLIDES.length} slides)`);

  const navegador = await chromium.launch();
  try {
    const pagina = await navegador.newPage({ viewport: { width: 1280, height: 720 } });
    await pagina.goto(`file:///${HTML_TEMP.replace(/\\/g, "/")}`, { waitUntil: "networkidle" });
    await pagina.emulateMedia({ media: "print" });
    await pagina.pdf({
      path: SAIDA,
      width: "1280px",
      height: "720px",
      printBackground: true,
      margin: { top: "0", bottom: "0", left: "0", right: "0" },
      pageRanges: `1-${SLIDES.length}`,
    });
  } finally {
    await navegador.close();
  }

  console.log(`PDF gerado: ${SAIDA}`);
}

main().catch((erro) => {
  console.error("Falhou:", erro);
  process.exit(1);
});
