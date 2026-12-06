/**
 * Etapa 64 (R3) — mede o que o navegador baixa na abertura do site (arquivos citados no index.html gerado).
 * Uso: npm run build && node scripts/medir-abertura.mjs
 */
import fs from "node:fs";
import zlib from "node:zlib";
const dir = "apps/web/dist";
const html = fs.readFileSync(`${dir}/index.html`, "utf8");
const arquivos = [...new Set([...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]))];
let bruto = 0, br = 0;
for (const a of arquivos) { const b = fs.readFileSync(`${dir}/${a}`); bruto += b.length; br += zlib.brotliCompressSync(b).length; }
console.log(`Abertura: ${arquivos.length} arquivos, ${Math.round(bruto / 1024)} KB sem compactar, ${Math.round(br / 1024)} KB compactados (Brotli, como a Vercel envia).`);
