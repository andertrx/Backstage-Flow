#!/usr/bin/env node
/**
 * Detector de mudanças para a documentação do CRM.
 *
 * Mostra o que mudou desde o último commit que tocou docs/documentacao/:
 * commits, migrations, Edge Functions, telas novas e os arquivos-fonte que a
 * documentação usa como verdade.
 *
 * Uso:
 *   node scripts/doc-mudancas.mjs              # o que mudou
 *   node scripts/doc-mudancas.mjs --checar-texto  # varredura de digitação
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Arquivos que, ao mudarem, afetam capítulos específicos da documentação. */
const FONTES = {
  "apps/web/src/components/layout/navigation.ts": "cap. 2 (menu) e cap. 3 (papéis)",
  "packages/shared/src/constants/permissions.ts": "cap. 3 (permissões) e cap. 6",
  "packages/shared/src/constants/roles.ts": "cap. 3 (papéis)",
  "packages/shared/src/platforms/catalog.ts": "cap. 1, 2 e 4 (plataformas)",
  "supabase/functions/_shared/platforms/meta/permissions.ts": "cap. 5 (Meta)",
  "supabase/functions/_shared/platforms/meta/config.ts": "cap. 5 (Meta)",
  "supabase/functions/_shared/platforms/google/config.ts": "cap. 5 (Google)",
  "apps/web/src/features/integrations/MetaIntegrationCard.tsx": "cap. 5 (Meta)",
  "apps/web/src/features/integrations/GoogleIntegrationCard.tsx": "cap. 5 (Google)",
  "apps/web/src/features/integrations/GoogleSheetsCard.tsx": "cap. 5 (Sheets)",
  "supabase/migrations/20261120130000_tracking_limpeza_diaria.sql": "cap. 4 e 6 (prazos)",
  "supabase/migrations/20261127182033_limpeza_fila_e_log_do_meta.sql": "cap. 4 e 6 (prazos)",
  "docs/PENDENCIAS.md": "cap. 7 (pendências)",
  "docs/DOMINIO.md": "cap. 8 (glossário)",
};

function git(args, silencioso = false) {
  try {
    return execFileSync("git", args, { cwd: RAIZ, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }).trim();
  } catch (erro) {
    if (!silencioso) console.error(`git ${args.join(" ")} falhou: ${erro.message}`);
    return "";
  }
}

function titulo(texto) {
  console.log(`\n\x1b[1m${texto}\x1b[0m`);
}

function lista(itens, vazio) {
  if (!itens.length) {
    console.log(`  \x1b[2m${vazio}\x1b[0m`);
    return;
  }
  for (const item of itens) console.log(`  ${item}`);
}

/* ------------------------------------------------------------------ */
/* 1. Commits desde a última atualização da documentação               */
/* ------------------------------------------------------------------ */
function mudancas() {
  const ultimo = git(["log", "-1", "--format=%H", "--", "docs/documentacao/"]);
  if (!ultimo) {
    console.error("Nenhum commit de documentação encontrado — a documentação nunca foi versionada.");
    process.exit(1);
  }
  const data = git(["log", "-1", "--format=%ad", "--date=short", ultimo]);
  console.log(`\x1b[1mDocumentação atualizada em:\x1b[0m ${data}  (\x1b[2m${ultimo.slice(0, 7)}\x1b[0m)`);

  const faixa = `${ultimo}..HEAD`;
  const commits = git(["log", "--oneline", "--no-decorate", faixa]);
  const listaCommits = commits ? commits.split("\n").filter(Boolean) : [];

  titulo(`Commits desde então (\x1b[1m${listaCommits.length}\x1b[0m)`);
  lista(listaCommits.slice(0, 60), "nenhum — o CRM não mudou");
  if (listaCommits.length > 60) console.log(`  \x1b[2m… e mais ${listaCommits.length - 60}\x1b[0m`);

  // Migrations novas
  const mig = git(["diff", "--name-status", faixa, "--", "supabase/migrations/"]);
  const migNovas = mig ? mig.split("\n").filter((l) => l.startsWith("A\t")).map((l) => l.split("\t")[1]) : [];
  titulo(`Migrations novas (\x1b[1m${migNovas.length}\x1b[0m)`);
  lista(migNovas, "nenhuma");

  // Edge Functions
  const funs = git(["diff", "--name-status", faixa, "--", "supabase/functions/"]);
  const funsMudou = funs
    ? funs
        .split("\n")
        .filter(Boolean)
        .map((l) => {
          const [status, ...resto] = l.split("\t");
          return `${status === "A" ? "+" : status === "D" ? "-" : "~"} ${resto[resto.length - 1]}`;
        })
    : [];
  titulo(`Edge Functions alteradas (\x1b[1m${funsMudou.length}\x1b[0m)`);
  lista(funsMudou.slice(0, 40), "nenhuma");
  if (funsMudou.length > 40) console.log(`  \x1b[2m… e mais ${funsMudou.length - 40}\x1b[0m`);

  // Telas novas
  const feats = git(["diff", "--name-status", faixa, "--", "apps/web/src/features/"]);
  const pastas = new Set();
  if (feats) {
    for (const linha of feats.split("\n").filter(Boolean)) {
      const partes = linha.split("\t");
      const caminho = partes[partes.length - 1];
      const m = caminho?.match(/^apps\/web\/src\/features\/([^/]+)/);
      if (m) pastas.add(`${partes[0] === "A" ? "+" : "~"} ${m[1]}`);
    }
  }
  titulo(`Áreas da interface tocadas (\x1b[1m${pastas.size}\x1b[0m)`);
  lista([...pastas], "nenhuma");

  // Arquivos-fonte que a documentação usa
  const fonteMudou = [];
  for (const [arquivo, onde] of Object.entries(FONTES)) {
    const out = git(["diff", "--name-only", faixa, "--", arquivo], true);
    if (out) fonteMudou.push(`${arquivo}  \x1b[2m→ ${onde}\x1b[0m`);
  }
  titulo(`Arquivos-fonte da documentação que mudaram (\x1b[1m${fonteMudou.length}\x1b[0m)`);
  lista(fonteMudou, "nenhum — a documentação pode estar em dia");

  // Pendências
  titulo("Pendências");
  const pend = readFileSync(join(RAIZ, "docs/PENDENCIAS.md"), "utf8");
  const abertas = (pend.match(/^- \[ \]/gm) || []).length;
  const feitas = (pend.match(/^- \[x\]/gim) || []).length;
  console.log(`  \x1b[1m${abertas}\x1b[0m em aberto · ${feitas} concluídas`);

  // Números atuais, para bater com o capítulo 1
  titulo("Números atuais (confira com o capítulo 1)");
  const tabelas = git(["grep", "-h", "-oE", "create table (if not exists )?public\\.[a-z_]+", "--", "supabase/migrations/"], true);
  const nTabelas = new Set(
    (tabelas || "")
      .split("\n")
      .map((l) => l.replace(/.*public\./, "").trim())
      .filter(Boolean),
  ).size;
  const nFuncoes = readdirSync(join(RAIZ, "supabase/functions")).filter(
    (d) => d !== "deno.json" && d !== "deno.lock" && existsSync(join(RAIZ, "supabase/functions", d, "index.ts")),
  ).length;
  const nCron = new Set(
    (git(["grep", "-h", "-oE", "cron\\.schedule\\('[^']+'", "--", "supabase/migrations/"], true) || "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean),
  ).size;
  const nEtapas = readdirSync(join(RAIZ, "docs")).filter((d) => /^etapa-/.test(d)).length;
  console.log(`  tabelas: ${nTabelas} · edge functions: ${nFuncoes} · cron: ${nCron} · etapas documentadas: ${nEtapas}`);
}

/* ------------------------------------------------------------------ */
/* 2. Varredura de digitação nos capítulos                             */
/* ------------------------------------------------------------------ */
/**
 * Varredura de digitação nos capítulos.
 *
 * Regras de alto sinal — cada uma pega um erro real de digitação em texto
 * técnico, sem acusar nome de tecnologia (WhatsApp, TanStack, JavaScript…).
 */
const REGRAS = [
  {
    nome: "vírgula sem espaço",
    re: /[a-zà-ú],[a-zà-ú]/g,
    exemplo: "vieram,contacts",
  },
  {
    nome: "artigo colado em palavra maiúscula",
    re: /\b[aeoà][A-ZÀ-Ú][a-zà-ú]{3,}\b/g,
    exemplo: "eHealth",
  },
  {
    nome: "espaço antes de pontuação",
    re: /\s+[,.;:]/g,
    exemplo: "nome , do cliente",
  },
  {
    nome: "palavra repetida",
    re: /\b([a-zà-ú]{3,})\s+\1\b/gi,
    exemplo: "o o cliente",
  },
];

function checarTexto() {
  const dir = join(RAIZ, "docs/documentacao");
  if (!existsSync(dir)) {
    console.error("docs/documentacao/ não encontrado.");
    process.exit(1);
  }
  const achados = [];
  for (const arquivo of readdirSync(dir).filter((f) => f.endsWith(".md"))) {
    const linhas = readFileSync(join(dir, arquivo), "utf8").split("\n");
    linhas.forEach((linha, i) => {
      // Tira o que não é prosa: código inline, URLs de link e alvos de link.
      // Assim a regra não acusa "SISTEMA.md" nem "docs/claude/ESTADO-ATUAL.md".
      const prosa = linha
        .replace(/`[^`]*`/g, "·")
        .replace(/\]\([^)]*\)/g, "]·")
        .replace(/\bhttps?:\/\/\S+/g, "·")
        .replace(/\b[\w-]+(\.[\w-]+){2,}\b/g, "·")
        .replace(/\.{3,}/g, "·")
        .replace(/\b[\w.-]+\/[\w./-]+/g, "·");
      for (const regra of REGRAS) {
        for (const m of prosa.matchAll(regra.re)) {
          achados.push(`${arquivo}:${i + 1}  [${regra.nome}] "${m[0].trim()}"  → ex.: ${regra.exemplo}`);
        }
      }
      const cjk = [...linha].filter((c) => /[　-鿿＀-￯]/.test(c));
      if (cjk.length) achados.push(`${arquivo}:${i + 1}  [caractere estranho] ${cjk.join("")}`);
    });
  }
  console.log(`\x1b[1mVarredura de digitação:\x1b[0m ${achados.length ? `${achados.length} aviso(s)` : "nenhum aviso"}`);
  for (const a of achados) console.log(`  ${a}`);
}

/* ------------------------------------------------------------------ */
if (process.argv.includes("--checar-texto")) {
  checarTexto();
} else {
  mudancas();
}
