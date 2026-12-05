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
for (const f of meus) {
  const r = spawnSync("node", [`e2e/${f}`], { cwd: "apps/web", encoding: "utf8", env: process.env, timeout: 10 * 60_000 });
  const saida = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  ok += (saida.match(/^ok - /gm) ?? []).length;
  if (r.status !== 0) { falhas.push(f); console.log(`✗ ${f}\n${saida.split("\n").filter((l) => /FALHOU|Error|erro/i.test(l)).slice(0, 6).join("\n")}`); }
  else console.log(`✓ ${f}`);
}
console.log(`\nParte ${parte}/${partes}: ${meus.length} arquivos, ${ok} verificações ok, ${falhas.length} com falha (${Math.round((Date.now() - t0) / 1000)} s).`);
if (falhas.length) { console.log(`Falharam: ${falhas.join(", ")}`); process.exit(1); }
