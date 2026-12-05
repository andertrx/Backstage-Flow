/**
 * Etapa 64 (R1) — roda os testes de navegador (apps/web/e2e/*.mjs) um por vez e resume.
 * Precisa do site gerado rodando (E2E_BASE_URL, ex.: http://localhost:4173 com `vite preview`).
 * Divisão em partes para rodar em paralelo no GitHub: PARTE=1 PARTES=4 node scripts/e2e-todos.mjs
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";

const dir = "apps/web/e2e";
const parte = Number(process.env.PARTE ?? 1), partes = Number(process.env.PARTES ?? 1);
const todos = fs.readdirSync(dir).filter((f) => f.endsWith(".mjs") && f !== "support.mjs").sort();
const meus = todos.filter((_, i) => i % partes === parte - 1);
const falhas = [];
let ok = 0;
const t0 = Date.now();
const instaveis = [];
const rodar = (f) => {
  const r = spawnSync("node", [`e2e/${f}`], { cwd: "apps/web", encoding: "utf8", env: process.env, timeout: 10 * 60_000 });
  const saida = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  return { passou: r.status === 0, saida, oks: (saida.match(/^ok - /gm) ?? []).length, erro: saida.split("\n").filter((l) => /FALHOU|Error|erro/i.test(l)).slice(0, 6).join("\n") };
};
for (const f of meus) {
  let r = rodar(f);
  if (!r.passou) {
    // Uma nova tentativa, só para separar "instável" (tempo da máquina) de "quebrado". Instável fica registrado e avisado.
    const primeiro = r.erro;
    r = rodar(f);
    if (r.passou) { instaveis.push(f); console.log(`⚠ ${f} — INSTÁVEL: falhou e passou na 2ª tentativa\n${primeiro}`); console.log(`::warning title=Teste instável::${f} falhou na 1ª tentativa e passou na 2ª (${primeiro.split("\n").find((l) => l.includes("FALHOU")) ?? "ver log"})`); }
  }
  ok += r.oks;
  if (!r.passou) { falhas.push(f); console.log(`✗ ${f}\n${r.erro}`); }
  else if (!instaveis.includes(f)) console.log(`✓ ${f}`);
}
console.log(`\nParte ${parte}/${partes}: ${meus.length} arquivos, ${ok} verificações ok, ${falhas.length} com falha, ${instaveis.length} instável(is) (${Math.round((Date.now() - t0) / 1000)} s).`);
if (instaveis.length) console.log(`Instáveis (passaram na 2ª tentativa): ${instaveis.join(", ")}`);
if (falhas.length) { console.log(`Falharam: ${falhas.join(", ")}`); process.exit(1); }
