#!/usr/bin/env node
/**
 * Gera o PDF da documentação do Backstage Flow.
 *
 * Lê os capítulos em docs/documentacao/*.md, monta um HTML de livro (capa, sumário, capítulos)
 * e imprime em PDF com o Playwright (que já é dependência do projeto).
 *
 * Uso:  node scripts/gerar-pdf-documentacao.mjs
 * Sai:  docs/documentacao/Backstage-Flow-Documentacao.pdf
 */
import { readFile, readdir, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIR_DOCS = join(RAIZ, "docs", "documentacao");
const SAIDA = join(DIR_DOCS, "Backstage-Flow-Documentacao.pdf");
const HTML_TEMP = join(DIR_DOCS, ".documentacao.html");

const CAPA = {
  titulo: "Backstage Flow",
  subtitulo: "Documentação do CRM da agência de tráfego pago",
  resumo:
    "Visão geral do produto, mapa completo das telas, papéis e permissões, arquitetura técnica, " +
    "passo a passo para conectar cada serviço externo, o que é guardado e por quanto tempo, e " +
    "as pendências em aberto.",
  data: "01/12/2026",
};

/** Ordem dos capítulos. O 00-INDICE é o sumário e entra no PDF como primeira parte. */
const ORDEM = [
  "00-INDICE.md",
  "01-VISAO-GERAL.md",
  "02-MAPA-DO-SISTEMA.md",
  "03-PERMISSOES-E-PAPEIS.md",
  "04-ARQUITETURA-TECNICA.md",
  "05-INTEGRACOES.md",
  "06-DADOS-PRIVACIDADE-SEGURANCA.md",
  "07-PENDENCIAS.md",
  "08-GLOSARIO.md",
];

/** Converte Markdown em HTML usando o marked (via npx, sem virar dependência do projeto). */
function markdownParaHtml(md) {
  const res = spawnSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["-y", "marked"],
    { input: md, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, shell: process.platform === "win32" },
  );
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(`marked falhou (${res.status}): ${res.stderr}`);
  return res.stdout;
}

/** Escapa para HTML (usado nos trechos que entram direto no template). */
function esc(txt) {
  return txt.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Extrai o texto do primeiro título h1 de um capítulo (para o sumário). */
function tituloDe(md) {
  const m = md.match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : "";
}

/** Tira o primeiro h1 e o bloco "> ..." de citação do corpo (já vão no cabeçalho). */
function corpoDe(md) {
  return md.replace(/^#\s+.+$/m, "").replace(/^\s*>\s.*$/gm, "").trim();
}

/** Números de capítulo para o cabeçalho de cada parte. */
function rotulo(nomeArquivo) {
  const m = nomeArquivo.match(/^(\d+)-(.+)\.md$/);
  return m ? { n: m[1], slug: m[2].replace(/-/g, " ") } : { n: "", slug: nomeArquivo };
}

/** Descrição de cada capítulo no sumário. Escrita à mão — não extraída do texto. */
const RESUMOS = {
  "00-INDICE.md": "Panorama da documentação, números do sistema e onde fica a documentação de cada etapa",
  "01-VISAO-GERAL.md": "O que é o CRM, para quem é, o que entrega, a arquitetura em uma tela e a stack",
  "02-MAPA-DO-SISTEMA.md": "Todas as telas do menu, na ordem real: o que cada uma faz, de onde vêm os dados e quem pode usar",
  "03-PERMISSOES-E-PAPEIS.md": "Os 7 papéis, a matriz das 24 permissões, quem enxerga quais clientes e a Central de Operações",
  "04-ARQUITETURA-TECNICA.md": "Banco, Edge Functions, agendadores, prazos de guarda, testes, publicação e o que está no ar",
  "05-INTEGRACOES.md": "Passo a passo de cada conexão: Meta Ads, Google Ads, Google Cloud, Sheets, Agenda, WhatsApp, Resend, Anthropic, Supabase e MCP",
  "06-DADOS-PRIVACIDADE-SEGURANCA.md": "O que é guardado, por quanto tempo, quem vê, LGPD e o que o CRM nunca faz",
  "07-PENDENCIAS.md": "68 itens em aberto, organizados por assunto, com quem resolve cada um",
  "08-GLOSARIO.md": "As palavras do negócio, do jeito que o sistema as usa",
};

/** Título de cada capítulo no sumário (o do índice é abreviado para não repetir a capa). */
const TITULOS_SUMARIO = {
  "00-INDICE.md": "Panorama da documentação",
};

const CSS = `
  @page { size: A4; margin: 20mm 16mm 18mm 16mm; }
  @page :first { margin: 0; }

  * { box-sizing: border-box; }

  :root {
    --tinta:        #16202c;
    --tinta-media:  #445266;
    --tinta-fraca:  #6b7a8f;
    --linha:        #dfe5ec;
    --fundo:        #ffffff;
    --fundo-suave:  #f5f7fa;
    --marca:        #1d4ed8;
    --marca-claro:  #eff4ff;
    --alerta:       #b45309;
    --alerta-fundo: #fffbeb;
    --ok:           #047857;
    --ok-fundo:     #ecfdf5;
  }

  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }

  body {
    font-family: "Inter", "Segoe UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
    color: var(--tinta);
    background: var(--fundo);
    font-size: 10.2pt;
    line-height: 1.62;
    margin: 0;
    padding: 0;
    text-rendering: optimizeLegibility;
  }

  /* ---------- Capa ---------- */
  .capa {
    page-break-after: always;
    height: 297mm;
    margin: 0;
    padding: 34mm 22mm 20mm 22mm;
    background:
      radial-gradient(1100px 520px at 82% -12%, #dbe6ff 0%, rgba(219,230,255,0) 62%),
      radial-gradient(760px 420px at 6% 108%, #e6edff 0%, rgba(230,237,255,0) 60%),
      linear-gradient(180deg, #ffffff 0%, #f7f9fc 100%);
    display: flex;
    flex-direction: column;
    position: relative;
  }
  .capa-marca {
    display: inline-flex; align-items: center; gap: 10px;
    font-size: 8.5pt; font-weight: 700; letter-spacing: 0.16em;
    text-transform: uppercase; color: var(--marca);
  }
  .capa-marca span {
    display: inline-block; width: 26px; height: 3px; border-radius: 2px; background: var(--marca);
  }
  .capa h1 {
    font-size: 40pt; line-height: 1.04; letter-spacing: -0.028em;
    margin: 34mm 0 0 0; font-weight: 800; color: var(--tinta);
    border-bottom: none; padding-bottom: 0;
  }
  .capa h2 {
    font-size: 15pt; font-weight: 500; color: var(--tinta-media);
    margin: 7mm 0 0 0; line-height: 1.45; letter-spacing: -0.01em; max-width: 132mm;
    padding-bottom: 7mm; border-bottom: 1px solid var(--linha);
  }
  .capa p.resumo {
    font-size: 10.5pt; color: var(--tinta-fraca); margin: 12mm 0 0 0; max-width: 128mm; line-height: 1.7;
  }
  .capa-fundo { margin-top: auto; }
  .capa-fita {
    border-top: 1px solid var(--linha); padding-top: 6mm;
    display: flex; justify-content: space-between; align-items: flex-end; gap: 10mm;
  }
  .capa-fita .rotulo {
    font-size: 8pt; letter-spacing: 0.12em; text-transform: uppercase; color: var(--tinta-fraca);
    font-weight: 700; margin-bottom: 2mm;
  }
  .capa-fita .valor { font-size: 11pt; font-weight: 650; color: var(--tinta); }
  .capa-fita .bloco { max-width: 62mm; }
  .capa-fita .bloco.dir { text-align: right; }

  /* ---------- Sumário ---------- */
  .sumario { page-break-after: always; }
  .sumario h1 {
    font-size: 22pt; letter-spacing: -0.022em; margin: 0 0 2mm 0; font-weight: 780;
  }
  .sumario .sub { color: var(--tinta-fraca); font-size: 10pt; margin: 0 0 9mm 0; }
  .sumario ol { list-style: none; padding: 0; margin: 0; counter-reset: cap; }
  .sumario li {
    counter-increment: cap; padding: 5.5mm 0 5.5mm 14mm; position: relative;
    border-bottom: 1px solid var(--linha);
  }
  .sumario li::before {
    content: counter(cap, decimal-leading-zero);
    position: absolute; left: 0; top: 5.5mm;
    font-size: 9pt; font-weight: 700; color: var(--marca);
    font-variant-numeric: tabular-nums;
  }
  .sumario li a { color: var(--tinta); text-decoration: none; font-weight: 640; font-size: 11.5pt; border-bottom: none; }
  .sumario li .det { display: block; color: var(--tinta-fraca); font-size: 9pt; margin-top: 1.4mm; font-weight: 400; }
  .sumario li .pag { float: right; color: var(--tinta-fraca); font-weight: 500; font-size: 9.5pt; }

  /* ---------- Capítulos ---------- */
  .capitulo { page-break-before: always; }
  .capitulo:first-of-type { page-break-before: avoid; }

  h1 {
    font-size: 22pt; line-height: 1.16; letter-spacing: -0.022em;
    margin: 0 0 7mm 0; font-weight: 780; color: var(--tinta);
    padding-bottom: 4mm; border-bottom: 2px solid var(--tinta);
  }
  h2 {
    font-size: 14pt; line-height: 1.3; letter-spacing: -0.014em;
    margin: 9mm 0 3.5mm 0; font-weight: 700; color: var(--tinta);
    break-after: avoid; page-break-after: avoid;
  }
  h3 {
    font-size: 11.4pt; letter-spacing: -0.008em;
    margin: 6.5mm 0 2.5mm 0; font-weight: 680; color: var(--tinta);
    break-after: avoid; page-break-after: avoid;
  }
  h4 {
    font-size: 10.2pt; margin: 5mm 0 2mm 0; font-weight: 680; color: var(--tinta-media);
    break-after: avoid; page-break-after: avoid;
  }

  p { margin: 0 0 3mm 0; orphans: 2; widows: 2; }

  strong { font-weight: 680; color: var(--tinta); }
  em { font-style: italic; }

  a { color: var(--marca); text-decoration: none; border-bottom: 1px solid #c3d4f7; }
  a:hover { border-bottom-color: var(--marca); }

  ul, ol { margin: 0 0 3.5mm 0; padding-left: 6mm; }
  li { margin-bottom: 1.4mm; }
  ul { list-style: none; padding-left: 5mm; }
  ul > li { position: relative; }
  ul > li::before {
    content: ""; position: absolute; left: -3.4mm; top: 2.1mm;
    width: 4px; height: 4px; border-radius: 50%; background: #9db4dd;
  }
  ol { list-style: decimal; }
  ol > li::marker { color: var(--marca); font-weight: 650; }

  blockquote {
    margin: 4mm 0; padding: 3.5mm 5mm; background: var(--marca-claro);
    border-left: 3px solid var(--marca); border-radius: 0 4px 4px 0;
    color: var(--tinta-media); font-size: 9.6pt;
  }
  blockquote p:last-child { margin-bottom: 0; }

  code {
    font-family: "JetBrains Mono", "Cascadia Mono", Consolas, "SF Mono", monospace;
    font-size: 8.6pt; background: var(--fundo-suave); padding: 0.6mm 1.4mm;
    border-radius: 3px; border: 1px solid var(--linha); color: #1e3a8a;
    white-space: nowrap;
  }
  pre {
    background: #0f1729; color: #e2e8f0; padding: 4mm 5mm; border-radius: 5px;
    overflow: visible; font-size: 8.4pt; line-height: 1.55; margin: 4mm 0;
    break-inside: avoid; page-break-inside: avoid;
  }
  pre code { background: none; border: none; padding: 0; color: inherit; font-size: inherit; white-space: pre; }

  table {
    width: 100%; border-collapse: collapse; margin: 4mm 0 5mm 0;
    font-size: 8.9pt; break-inside: auto; page-break-inside: auto;
  }
  thead { display: table-header-group; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  /* Tabela sem cabeçalho: colapsa a faixa vazia que o marked gera. */
  thead:has(th:empty) { display: none; }
  th:empty { display: none; }
  th {
    text-align: left; font-weight: 680; color: var(--tinta);
    background: var(--fundo-suave); border-bottom: 1.5px solid var(--tinta);
    padding: 2.4mm 3mm; font-size: 8.5pt; letter-spacing: 0.01em;
  }
  td { padding: 2.2mm 3mm; border-bottom: 1px solid var(--linha); vertical-align: top; }
  tbody tr:nth-child(even) td { background: #fafbfd; }
  td code { white-space: normal; }

  hr { border: none; border-top: 1px solid var(--linha); margin: 6mm 0; }

  /* ---------- Rodapé e cabeçalho ---------- */
  .rodape {
    position: fixed; bottom: -10mm; left: 0; right: 0;
    display: flex; justify-content: space-between; align-items: center;
    font-size: 7.8pt; color: var(--tinta-fraca);
    border-top: 1px solid var(--linha); padding-top: 2mm;
  }
  .rodape .num { font-variant-numeric: tabular-nums; }

  /* ---------- Caixa de destaque ---------- */
  .destaque {
    border: 1px solid var(--linha); border-left: 3px solid var(--marca);
    background: var(--marca-claro); border-radius: 0 5px 5px 0;
    padding: 4mm 5mm; margin: 4mm 0; font-size: 9.4pt;
  }
  .destaque p:last-child { margin-bottom: 0; }
`;

/** Constrói o HTML completo do livro. */
function montarHtml(capitulos) {
  const partes = [];

  // Capa
  partes.push(`
    <section class="capa">
      <div class="capa-marca"><span></span>Documentação técnica</div>
      <h1>${esc(CAPA.titulo)}</h1>
      <h2>${esc(CAPA.subtitulo)}</h2>
      <p class="resumo">${esc(CAPA.resumo)}</p>
      <div class="capa-fundo">
        <div class="capa-fita">
          <div class="bloco">
            <div class="rotulo">Estado do sistema</div>
            <div class="valor">${esc(CAPA.data)}</div>
          </div>
          <div class="bloco dir">
            <div class="rotulo">Identificação</div>
            <div class="valor">${capitulos.length} capítulos · ${esc(CAPA.titulo)}</div>
          </div>
        </div>
      </div>
    </section>`);

  // Sumário
  const itens = capitulos
    .map((c, i) => {
      const resumo = RESUMOS[c.nome] || "";
      return `<li><a href="#cap${i}">${esc(TITULOS_SUMARIO[c.nome] || c.titulo)}</a><span class="pag"></span>${
        resumo ? `<span class="det">${esc(resumo)}</span>` : ""
      }</li>`;
    })
    .join("");
  partes.push(`
    <section class="sumario">
      <h1>Sumário</h1>
      <p class="sub">${capitulos.length} capítulos</p>
      <ol>${itens}</ol>
    </section>`);

  // Capítulos
  capitulos.forEach((c, i) => {
    partes.push(`
      <section class="capitulo" id="cap${i}">
        ${c.html}
      </section>`);
  });

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<title>${esc(CAPA.titulo)} — Documentação</title>
<style>${CSS}</style>
</head>
<body>
${partes.join("\n")}
<div class="rodape">
  <span>Backstage Flow — documentação do CRM</span>
  <span class="num">${esc(CAPA.data)}</span>
</div>
</body>
</html>`;
}

async function main() {
  if (!existsSync(DIR_DOCS)) {
    console.error(`Pasta não encontrada: ${DIR_DOCS}`);
    process.exit(1);
  }

  const disponiveis = await readdir(DIR_DOCS);
  const capitulos = [];
  for (const nome of ORDEM) {
    if (!disponiveis.includes(nome)) {
      console.warn(`Aviso: capítulo "${nome}" não encontrado — pulando.`);
      continue;
    }
    const md = await readFile(join(DIR_DOCS, nome), "utf8");
    const titulo = tituloDe(md);
    const corpo = corpoDe(md);
    const html = await markdownParaHtml(corpo);
    capitulos.push({ nome, titulo, corpo, html });
  }

  if (!capitulos.length) {
    console.error("Nenhum capítulo encontrado.");
    process.exit(1);
  }

  const html = montarHtml(capitulos);
  await writeFile(HTML_TEMP, html, "utf8");
  console.log(`HTML montado: ${HTML_TEMP} (${capitulos.length} capítulos)`);

  const navegador = await chromium.launch();
  try {
    const pagina = await navegador.newPage();
    await pagina.goto(`file:///${HTML_TEMP.replace(/\\/g, "/")}`, { waitUntil: "networkidle" });
    await pagina.emulateMedia({ media: "print" });

    // Número da página no rodapé (o CSS não faz contador de página em PDF).
    await pagina.addStyleTag({
      content: `
        @page { @bottom-center { content: counter(page); } }
      `,
    });

    await pagina.pdf({
      path: SAIDA,
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<div></div>",
      footerTemplate: `
        <div style="width:100%;font-size:7.6pt;color:#6b7a8f;font-family:Segoe UI,Arial,sans-serif;
                    padding:0 16mm;display:flex;justify-content:space-between;">
          <span>Backstage Flow — documentação do CRM</span>
          <span><span class="pageNumber"></span> / <span class="totalPages"></span></span>
        </div>`,
      margin: { top: "20mm", bottom: "18mm", left: "16mm", right: "16mm" },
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
