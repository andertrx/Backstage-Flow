/**
 * Etapa 64 (R7) — move arquivos do site (apps/web/src) e reescreve os imports de TODOS os arquivos que os usam.
 * Uso: node scripts/mover-arquivos.mjs mapa.json [--simular]
 * mapa.json: { "features/operations/TaskBits.tsx": "features/operations/tarefas/TaskBits.tsx", ... }  (caminhos a partir de apps/web/src)
 * Só mexe em caminhos de import ("@/..." e "./..." / "../..."); não altera nenhuma outra linha.
 */
import fs from "node:fs";
import path from "node:path";

const SRC = path.resolve("apps/web/src");
const mapaArq = process.argv[2];
const simular = process.argv.includes("--simular");
if (!mapaArq) { console.error("Uso: node scripts/mover-arquivos.mjs mapa.json [--simular]"); process.exit(1); }
const mapa = Object.fromEntries(Object.entries(JSON.parse(fs.readFileSync(mapaArq, "utf8"))).map(([a, b]) => [path.join(SRC, a), path.join(SRC, b)]));
for (const [a, b] of Object.entries(mapa)) {
  if (!fs.existsSync(a)) throw new Error(`Não existe: ${a}`);
  if (fs.existsSync(b)) throw new Error(`Já existe: ${b}`);
}

function listar(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? listar(path.join(dir, d.name)) : /\.(tsx?|jsx?|mjs)$/.test(d.name) ? [path.join(dir, d.name)] : []));
}
const arquivos = listar(SRC);
const novo = (abs) => mapa[abs] ?? abs;
const RE = /((?:\bfrom|\bimport\(|\bvi\.mock\(|\bvi\.importActual\(|\brequire\()\s*)(["'])([^"']+)\2/g;

const reescritas = new Map();
let trocas = 0;
for (const f of arquivos) {
  const src = fs.readFileSync(f, "utf8");
  const dest = novo(f);
  const out = src.replace(RE, (todo, pre, asp, spec) => {
    let alvo;
    if (spec.startsWith("@/")) alvo = path.join(SRC, spec.slice(2));
    else if (spec.startsWith(".")) alvo = path.resolve(path.dirname(f), spec);
    else return todo;
    const alvoNovo = novo(alvo);
    if (alvoNovo === alvo && dest === f) return todo; // nada se moveu
    let novoSpec;
    if (spec.startsWith("@/")) novoSpec = "@/" + path.relative(SRC, alvoNovo).split(path.sep).join("/");
    else { novoSpec = path.relative(path.dirname(dest), alvoNovo).split(path.sep).join("/"); if (!novoSpec.startsWith(".")) novoSpec = "./" + novoSpec; }
    if (novoSpec === spec) return todo;
    trocas++;
    return `${pre}${asp}${novoSpec}${asp}`;
  });
  if (out !== src) reescritas.set(f, out);
}
console.log(`${Object.keys(mapa).length} arquivo(s) a mover, ${trocas} import(s) a reescrever em ${reescritas.size} arquivo(s).`);
if (simular) process.exit(0);

for (const [f, conteudo] of reescritas) fs.writeFileSync(f, conteudo);
for (const [a, b] of Object.entries(mapa)) { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.renameSync(a, b); }
console.log("Feito.");
