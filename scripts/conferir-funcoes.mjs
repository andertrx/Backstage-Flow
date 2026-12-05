/**
 * Etapa 64 (R1) — confere se o código de cada Edge Function mudou DEPOIS da última publicação registrada
 * em supabase/functions/PUBLICADAS.json. Segue os imports (inclui _shared e packages/shared).
 * Uso: node scripts/conferir-funcoes.mjs [--estrito]   (--estrito sai com erro se houver função desatualizada)
 * Não acessa o Supabase nem segredos: só o git e os arquivos.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = "supabase/functions";
const reg = JSON.parse(fs.readFileSync(`${ROOT}/PUBLICADAS.json`, "utf8")).funcoes;
const estrito = process.argv.includes("--estrito");

function arquivosDa(fn) {
  const vistos = new Set();
  const pilha = [`${ROOT}/${fn}/index.ts`];
  while (pilha.length) {
    const f = pilha.pop();
    if (vistos.has(f) || !fs.existsSync(f)) continue;
    vistos.add(f);
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(/(?:import|export)[^"']*?from\s*["'](\.[^"']+)["']|import\(\s*["'](\.[^"']+)["']\s*\)/g)) {
      pilha.push(path.normalize(path.join(path.dirname(f), m[1] ?? m[2])));
    }
  }
  return [...vistos];
}

const git = (...a) => execFileSync("git", a, { encoding: "utf8" }).trim();
const pastas = fs.readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "_shared").map((d) => d.name);
let desatualizadas = 0;
for (const fn of pastas.sort()) {
  const r = reg[fn];
  if (!r) { console.log(`⚠ ${fn}: não está em PUBLICADAS.json (nunca publicada ou registro faltando)`); desatualizadas++; continue; }
  if (r.pendente) { desatualizadas++; console.log(`⚠ ${fn} (v${r.versao}): ${r.pendente}`); continue; }
  const arqs = arquivosDa(fn);
  // Sem commit registrado (publicações antigas): folga de 3 h, porque o commit costuma ser feito logo depois de publicar.
  const ref = r.commit ? [`${r.commit}..HEAD`] : [`--since=${new Date(Date.parse(r.publicada_em) + 3 * 3600_000).toISOString()}`];
  const depois = git("log", "--format=%h %ad %s", "--date=short", ...ref, "--", ...arqs).split("\n").filter(Boolean);
  if (depois.length) {
    desatualizadas++;
    console.log(`⚠ ${fn} (v${r.versao}, publicada ${r.publicada_em.slice(0, 10)}): ${depois.length} mudança(s) no código depois da publicação`);
    for (const l of depois.slice(0, 3)) console.log(`    ${l.slice(0, 110)}`);
  }
}
console.log(desatualizadas ? `\n${desatualizadas} função(ões) com código diferente do registrado como publicado.` : "Todas as funções batem com o registro de publicação.");
if (estrito && desatualizadas) process.exit(1);
