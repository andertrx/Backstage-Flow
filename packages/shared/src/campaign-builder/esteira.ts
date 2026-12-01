/**
 * Fase J.2 — "Esteira de criativos": subir criativos novos num conjunto que JÁ EXISTE no Meta.
 *
 * Cada criativo pode ter até dois arquivos: um para o Feed e um vertical (9:16) para Stories e Reels, com até 5 textos e 5 títulos
 * (o Meta escolhe a combinação na entrega). O formato foi lido do anúncio "Moda Masculina no Atacado" (conta Vonks, 27/11/2026):
 * 2 vídeos + 3 textos + 3 títulos no mesmo criativo, com regras de posicionamento (docs 35.13).
 *
 * Fica guardado em builder_drafts.data com `kind: "esteira"`. Nada aqui fala com o Meta.
 */
import { type AutomationControl, DEFAULT_CONTROL, normalizeControl, urlTagsProblem } from "./automations.ts";
import { AD_CTAS, type AdCta } from "./catalog.ts";
import type { CheckItem } from "./checklist.ts";

export const ESTEIRA_SCHEMA = 1;
export const ESTEIRA_MAX_ITEMS = 20;
export const ESTEIRA_MAX_TEXTS = 5;
/** Conjuntos de uma vez (o escolhido + os extras), 01/12/2026. */
export const ESTEIRA_MAX_TARGETS = 10;
/** Anúncios por envio (criativos × conjuntos): mantém o envio dentro do tempo do servidor. */
export const ESTEIRA_MAX_ADS = 40;

/** Arquivo do Drive usado num criativo. Depois de "preparado", guarda o código que o Meta deu (vídeo ou imagem) nesta conta. */
export interface EsteiraMedia {
  fileId: string;
  name: string;
  kind: "image" | "video";
  width: number | null;
  height: number | null;
  /** Vídeo já enviado e processado no Meta. */
  metaVideoId: string;
  metaThumb: string;
  /** Imagem já enviada ao Meta. */
  metaHash: string;
}

export interface EsteiraItem {
  id: string;
  /** Nome do anúncio (vem do nome do arquivo e pode ser trocado). */
  name: string;
  feed: EsteiraMedia | null;
  vertical: EsteiraMedia | null;
  bodies: string[];
  titles: string[];
  description: string;
}

/** Conjunto que já existe no Meta (códigos do Meta) e o destino dele, lido do Meta quando você escolhe. */
export interface EsteiraTarget {
  adSetId: string;
  adSetName: string;
  campaignId: string;
  campaignName: string;
  /** destination_type do conjunto ("WHATSAPP", "WEBSITE"...). Vazio = site. */
  destinationType: string;
}

export interface EsteiraDraft {
  kind: "esteira";
  schema: number;
  target: EsteiraTarget | null;
  /**
   * Outros conjuntos que recebem os MESMOS anúncios, com o MESMO nome (01/12/2026, pedido do Ander).
   * Precisam ter o mesmo destino do conjunto principal (site, WhatsApp...). O principal não entra aqui.
   */
  extraTargets: EsteiraTarget[];
  pageId: string;
  instagramId: string;
  /** Só para conjuntos que levam ao site. */
  link: string;
  cta: AdCta | "";
  /** Textos padrão: entram em todo criativo novo; "Aplicar a todos" copia para os que já existem. */
  defaults: { bodies: string[]; titles: string[]; description: string };
  /** Controle total (J.1). Os posicionamentos não se aplicam: o conjunto existente não é alterado. */
  control: AutomationControl;
  /**
   * Onde vai o arquivo VERTICAL quando o criativo tem dois arquivos (o outro vai para o resto dos posicionamentos do conjunto).
   * Vem do padrão, do anúncio-modelo ("copiar") ou da escolha manual.
   */
  verticalPlacements: VerticalPlacements;
  /**
   * Rastreamento do anúncio (tracking_specs: pixel, eventos do app...), copiado do anúncio-modelo exatamente como está lá.
   * null = não copiado (o anúncio sai sem rastreamento definido); [] = o modelo não tem nada marcado.
   */
  trackingSpecs: Record<string, unknown>[] | null;
  /** De onde vieram os posicionamentos do vertical e o rastreamento (para a tela explicar). */
  copiedFrom: { adId: string; adName: string } | null;
  items: EsteiraItem[];
}

/** Posicionamentos que podem receber o arquivo vertical (9:16). */
export const VERTICAL_OPTIONS = [
  { platform: "facebook", position: "story", label: "Stories do Facebook" },
  { platform: "facebook", position: "facebook_reels", label: "Reels do Facebook" },
  { platform: "facebook", position: "instream_video", label: "Vídeo in-stream do Facebook" },
  { platform: "instagram", position: "story", label: "Stories do Instagram" },
  { platform: "instagram", position: "reels", label: "Reels do Instagram" },
] as const;
export interface VerticalPlacements { facebook_positions: string[]; instagram_positions: string[] }
export const DEFAULT_VERTICAL: VerticalPlacements = { facebook_positions: ["story", "facebook_reels"], instagram_positions: ["story", "reels"] };

const FB_VERTICAL = VERTICAL_OPTIONS.filter((o) => o.platform === "facebook").map((o) => o.position as string);
const IG_VERTICAL = VERTICAL_OPTIONS.filter((o) => o.platform === "instagram").map((o) => o.position as string);

/** Limpa uma lista de posicionamentos do vertical (só os que a esteira conhece, sem repetir). */
export function normalizeVertical(raw: unknown): VerticalPlacements {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_VERTICAL };
  const r = raw as Record<string, unknown>;
  const pick = (v: unknown, allowed: string[]) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && allowed.includes(x)))] : []);
  return { facebook_positions: pick(r.facebook_positions, FB_VERTICAL), instagram_positions: pick(r.instagram_positions, IG_VERTICAL) };
}

/** Rastreamento (tracking_specs) seguro para guardar e reenviar: lista de objetos simples, tamanho limitado. */
export function normalizeTracking(raw: unknown): Record<string, unknown>[] | null {
  if (raw === null || raw === undefined) return null;
  if (!Array.isArray(raw)) return null;
  const list = raw.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x)).slice(0, 20);
  try {
    if (JSON.stringify(list).length > 6000) return null;
  } catch {
    return null;
  }
  return list;
}

/** Pixels marcados no rastreamento (para mostrar na tela). */
export function trackingPixels(specs: Record<string, unknown>[] | null): string[] {
  if (!specs) return [];
  const out = new Set<string>();
  for (const s of specs) {
    const p = s.fb_pixel;
    for (const id of Array.isArray(p) ? p : p !== undefined ? [p] : []) if (/^\d{5,30}$/.test(String(id))) out.add(String(id));
  }
  return [...out];
}

export const MESSAGING_DESTINATIONS = ["WHATSAPP", "MESSENGER", "INSTAGRAM_DIRECT"] as const;
export const esteiraToWebsite = (dest: string) => dest === "" || dest === "WEBSITE" || dest === "UNDEFINED";
export const esteiraSupported = (dest: string) => esteiraToWebsite(dest) || (MESSAGING_DESTINATIONS as readonly string[]).includes(dest);

const newId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `id-${Math.random().toString(36).slice(2)}${Date.now()}`);

export function newEsteira(): EsteiraDraft {
  return {
    kind: "esteira", schema: ESTEIRA_SCHEMA, target: null, extraTargets: [], pageId: "", instagramId: "", link: "", cta: "",
    defaults: { bodies: ["", "", ""], titles: ["", "", ""], description: "" }, control: { ...DEFAULT_CONTROL },
    verticalPlacements: { ...DEFAULT_VERTICAL }, trackingSpecs: null, copiedFrom: null, items: [],
  };
}

export function newEsteiraItem(d: EsteiraDraft, over: Partial<EsteiraItem> = {}): EsteiraItem {
  return { id: newId(), name: "", feed: null, vertical: null, bodies: [...d.defaults.bodies], titles: [...d.defaults.titles], description: d.defaults.description, ...over };
}

export const isEsteira = (raw: unknown): boolean => !!raw && typeof raw === "object" && (raw as { kind?: unknown }).kind === "esteira";

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const digits = (v: unknown, max = 30) => (/^\d{1,30}$/.test(str(v, max)) ? str(v, max) : "");
const texts = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, ESTEIRA_MAX_TEXTS).map((x) => str(x, max)) : []);
const dim = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : null);

function normalizeMedia(raw: unknown): EsteiraMedia | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  const fileId = str(m.fileId, 100);
  if (!/^[A-Za-z0-9_-]{10,100}$/.test(fileId)) return null;
  const thumb = str(m.metaThumb, 1000);
  return {
    fileId, name: str(m.name, 200), kind: m.kind === "video" ? "video" : "image", width: dim(m.width), height: dim(m.height),
    metaVideoId: digits(m.metaVideoId), metaThumb: thumb.startsWith("https://") ? thumb : "", metaHash: /^[A-Za-z0-9]{8,64}$/.test(str(m.metaHash, 64)) ? str(m.metaHash, 64) : "",
  };
}

/** Lê o JSON salvo e devolve uma esteira completa e segura. */
export function normalizeEsteira(raw: unknown): EsteiraDraft {
  const base = newEsteira();
  if (!isEsteira(raw)) return base;
  const r = raw as Record<string, unknown>;
  const t = (r.target ?? null) as Record<string, unknown> | null;
  const toTarget = (x: Record<string, unknown> | null): EsteiraTarget | null => x && digits(x.adSetId)
    ? { adSetId: digits(x.adSetId), adSetName: str(x.adSetName, 300), campaignId: digits(x.campaignId), campaignName: str(x.campaignName, 300), destinationType: str(x.destinationType, 40).replace(/[^A-Z_]/g, "") }
    : null;
  const target = toTarget(t);
  const seenTargets = new Set(target ? [target.adSetId] : []);
  const extraTargets = (Array.isArray(r.extraTargets) ? r.extraTargets : [])
    .map((x) => toTarget(x && typeof x === "object" ? (x as Record<string, unknown>) : null))
    .filter((x): x is EsteiraTarget => !!x && !seenTargets.has(x.adSetId) && !!seenTargets.add(x.adSetId))
    .slice(0, ESTEIRA_MAX_TARGETS - 1);
  const df = (r.defaults ?? {}) as Record<string, unknown>;
  const ctas = AD_CTAS.map((x) => x.id) as AdCta[];
  const items = (Array.isArray(r.items) ? r.items : []).slice(0, ESTEIRA_MAX_ITEMS).map((x): EsteiraItem => {
    const i = (x ?? {}) as Record<string, unknown>;
    return {
      id: str(i.id, 80) || newId(), name: str(i.name, 200), feed: normalizeMedia(i.feed), vertical: normalizeMedia(i.vertical),
      bodies: texts(i.bodies, 2000), titles: texts(i.titles, 255), description: str(i.description, 400),
    };
  });
  return {
    kind: "esteira", schema: ESTEIRA_SCHEMA, target, extraTargets: target ? extraTargets : [], pageId: digits(r.pageId, 40), instagramId: digits(r.instagramId, 40), link: str(r.link, 2000),
    cta: ctas.includes(r.cta as AdCta) ? (r.cta as AdCta) : "",
    defaults: { bodies: texts(df.bodies, 2000), titles: texts(df.titles, 255), description: str(df.description, 400) },
    control: normalizeControl(r.control),
    verticalPlacements: r.verticalPlacements === undefined ? { ...DEFAULT_VERTICAL } : normalizeVertical(r.verticalPlacements),
    trackingSpecs: normalizeTracking(r.trackingSpecs),
    copiedFrom: r.copiedFrom && typeof r.copiedFrom === "object" && /^\d{5,30}$/.test(str((r.copiedFrom as Record<string, unknown>).adId, 30))
      ? { adId: str((r.copiedFrom as Record<string, unknown>).adId, 30), adName: str((r.copiedFrom as Record<string, unknown>).adName, 300) } : null,
    items,
  };
}

/** Textos preenchidos (sem vazios nem repetidos). */
export const filledTexts = (list: string[]) => [...new Set(list.map((x) => x.trim()).filter(Boolean))];

// ---------------------------------------------------------------------------
// Pares do Drive: o formato real do arquivo decide; se não der, o nome decide.
// ---------------------------------------------------------------------------

export type Slot = "vertical" | "feed";
const VERTICAL_TOKEN = /(?:^|[\s._-])(9x16|9-16|stories|story|reels|reel|vertical|vert)(?=$|[\s._-])/i;
const FEED_TOKEN = /(?:^|[\s._-])(4x5|4-5|1x1|1-1|feed|quadrado|square|horizontal|16x9)(?=$|[\s._-])/i;

/** Vertical (9:16) vai para Stories e Reels; quadrado, 4:5 e horizontal vão para o Feed. */
export function slotOf(f: { name: string; width: number | null; height: number | null }): Slot | null {
  if (f.width && f.height) {
    const ratio = f.height / f.width;
    if (ratio >= 1.5) return "vertical";
    if (ratio <= 1.3) return "feed";
  }
  if (VERTICAL_TOKEN.test(f.name)) return "vertical";
  if (FEED_TOKEN.test(f.name)) return "feed";
  return null;
}

/** Nome-base do arquivo, sem extensão e sem as marcas de formato: "OFERTA-01_9x16.mp4" → "OFERTA-01". */
export function baseName(name: string): string {
  let b = name.replace(/\.[A-Za-z0-9]{2,5}$/, "");
  for (let i = 0; i < 3; i++) b = b.replace(new RegExp(`${VERTICAL_TOKEN.source}|${FEED_TOKEN.source}`, "ig"), "");
  return b.replace(/[\s._-]+$/g, "").replace(/^[\s._-]+/g, "").trim() || name;
}

export interface DriveMediaFile { id: string; name: string; kind: "image" | "video"; width: number | null; height: number | null }
export interface ProposedItem { name: string; feed: DriveMediaFile | null; vertical: DriveMediaFile | null; paired: boolean }

/**
 * Junta os arquivos em criativos. Dois arquivos com o mesmo nome-base, do mesmo tipo, um vertical e um de Feed, viram UM criativo.
 * O resto vira um criativo de um arquivo só (marcado "sem par"), para você juntar à mão se quiser.
 */
export function pairDriveFiles(files: DriveMediaFile[]): ProposedItem[] {
  const groups = new Map<string, DriveMediaFile[]>();
  for (const f of files) {
    const key = `${f.kind}|${baseName(f.name).toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  const out: ProposedItem[] = [];
  for (const list of groups.values()) {
    // Par "001 Feed" + "001": quando só um diz que é Feed e o outro não tem marca nem formato conhecido, o outro é o vertical
    // (não depende do Drive já ter informado o tamanho do vídeo).
    const slots = list.map((f) => slotOf(f));
    if (list.length === 2 && slots.includes("feed") && slots.includes(null)) {
      const feed = list[slots.indexOf("feed")];
      out.push({ name: baseName(feed.name), feed, vertical: list[slots.indexOf(null)], paired: true });
      continue;
    }
    const v = list.filter((f) => slotOf(f) === "vertical");
    const fd = list.filter((f) => slotOf(f) !== "vertical");
    if (list.length === 2 && v.length === 1 && fd.length === 1) {
      out.push({ name: baseName(fd[0].name), feed: fd[0], vertical: v[0], paired: true });
      continue;
    }
    for (const f of list) {
      const vertical = slotOf(f) === "vertical";
      out.push({ name: baseName(f.name), feed: vertical ? null : f, vertical: vertical ? f : null, paired: false });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
}

export function toMedia(f: DriveMediaFile): EsteiraMedia {
  return { fileId: f.id, name: f.name, kind: f.kind, width: f.width, height: f.height, metaVideoId: "", metaThumb: "", metaHash: "" };
}

export const mediaReady = (m: EsteiraMedia | null) => !m || (m.kind === "video" ? !!m.metaVideoId && !!m.metaThumb : !!m.metaHash);
/** Arquivos que ainda precisam ser enviados ao Meta (sem repetir o mesmo arquivo). */
export function mediaToPrepare(d: EsteiraDraft): EsteiraMedia[] {
  const seen = new Set<string>();
  const out: EsteiraMedia[] = [];
  for (const i of d.items) for (const m of [i.feed, i.vertical]) {
    if (m && !mediaReady(m) && !seen.has(m.fileId)) { seen.add(m.fileId); out.push(m); }
  }
  return out;
}

/** Depois de enviar um arquivo ao Meta, grava o código em TODOS os criativos que usam o mesmo arquivo. */
export function applyPrepared(d: EsteiraDraft, fileId: string, r: { videoId?: string; thumbnail?: string; hash?: string }): EsteiraDraft {
  const upd = (m: EsteiraMedia | null) => (m && m.fileId === fileId ? { ...m, metaVideoId: r.videoId ?? m.metaVideoId, metaThumb: r.thumbnail ?? m.metaThumb, metaHash: r.hash ?? m.metaHash } : m);
  return { ...d, items: d.items.map((i) => ({ ...i, feed: upd(i.feed), vertical: upd(i.vertical) })) };
}

// ---------------------------------------------------------------------------
// Conferência
// ---------------------------------------------------------------------------

const secret = /EAA[A-Za-z0-9]{20,}|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.|(senha|password|token|secret|api[_-]?key)\s*[:=]\s*\S{4,}/i;
const isHttps = (u: string) => { try { return new URL(u).protocol === "https:"; } catch { return false; } };

export function checkEsteira(d: EsteiraDraft): CheckItem[] {
  const out: CheckItem[] = [];
  const err = (where: CheckItem["where"], message: string, refId?: string) => out.push({ level: "erro", where, message, refId });
  const warn = (where: CheckItem["where"], message: string, refId?: string) => out.push({ level: "aviso", where, message, refId });
  if (secret.test(JSON.stringify(d))) err("campanha", "Parece que há uma senha, token ou chave em algum campo. Retire antes de seguir.");
  if (!d.target) err("conjunto", "Escolha o conjunto que vai receber os criativos.");
  const dest = d.target?.destinationType ?? "";
  if (d.target && !esteiraSupported(dest)) err("conjunto", `Este conjunto leva para "${dest}". A esteira sobe criativos para conjuntos de site, WhatsApp, Messenger ou Direct. Para os outros, use o Gerenciador.`);
  for (const x of d.extraTargets) {
    if (x.destinationType !== dest) err("conjunto", `O conjunto "${x.adSetName}" leva para outro destino. Todos os conjuntos escolhidos precisam ter o mesmo destino do principal.`);
  }
  if (d.extraTargets.length + 1 > ESTEIRA_MAX_TARGETS) err("conjunto", `Escolha até ${ESTEIRA_MAX_TARGETS} conjuntos por vez.`);
  const totalAds = d.items.length * esteiraTargets(d).length;
  if (d.extraTargets.length && totalAds > ESTEIRA_MAX_ADS) err("conjunto", `Seriam ${totalAds} anúncios de uma vez (criativos × conjuntos). Suba até ${ESTEIRA_MAX_ADS} por vez.`);
  if (!d.pageId) err("campanha", "Escolha a página do Facebook que publica os anúncios.");
  if (!d.instagramId) warn("campanha", "Sem Instagram, os anúncios saem só com a página do Facebook.");
  if (d.target && esteiraToWebsite(dest)) {
    if (!d.link.trim()) err("campanha", "Informe o link de destino.");
    else if (!isHttps(d.link.trim())) err("campanha", "O link precisa começar com https://.");
    if (!d.cta || d.cta === "NO_BUTTON") err("campanha", "Escolha o botão (CTA).");
  }
  const tags = urlTagsProblem(d.control.urlTags);
  if (tags) err("campanha", tags);
  const hasPairs = d.items.some((i) => i.feed && i.vertical);
  if (hasPairs && !d.verticalPlacements.facebook_positions.length && !d.verticalPlacements.instagram_positions.length) {
    err("campanha", "Escolha pelo menos um posicionamento para o arquivo vertical (Stories, Reels ou in-stream).");
  }
  if (d.trackingSpecs === null && d.items.length) warn("campanha", "Rastreamento (pixel) não copiado: use \"Copiar do anúncio\" para o anúncio sair com o mesmo rastreamento do modelo.");
  if (d.control.enhancements) warn("campanha", "Melhorias automáticas do Meta ligadas: o Meta pode mexer em vídeo, imagem, texto e botão.");
  if (d.items.length === 0) err("anuncio", "Adicione pelo menos um criativo (leia a pasta do Drive).");
  if (d.items.length > ESTEIRA_MAX_ITEMS) err("anuncio", `Suba até ${ESTEIRA_MAX_ITEMS} criativos por vez.`);
  for (const i of d.items) {
    const label = i.name.trim() || "Criativo sem nome";
    if (i.name.trim().length < 2) err("anuncio", `${label}: dê um nome ao anúncio.`, i.id);
    if (!i.feed && !i.vertical) err("anuncio", `${label}: escolha pelo menos um arquivo.`, i.id);
    if (i.feed && i.vertical && i.feed.kind !== i.vertical.kind) err("anuncio", `${label}: os dois arquivos precisam ser do mesmo tipo (dois vídeos ou duas imagens).`, i.id);
    if (i.feed && i.vertical && i.feed.fileId === i.vertical.fileId) err("anuncio", `${label}: o arquivo do Feed e o vertical são o mesmo.`, i.id);
    const bodies = filledTexts(i.bodies);
    const titles = filledTexts(i.titles);
    if (bodies.length === 0) err("anuncio", `${label}: escreva pelo menos um texto principal.`, i.id);
    if (bodies.length > ESTEIRA_MAX_TEXTS || titles.length > ESTEIRA_MAX_TEXTS) err("anuncio", `${label}: o Meta aceita até ${ESTEIRA_MAX_TEXTS} textos e ${ESTEIRA_MAX_TEXTS} títulos.`, i.id);
    if (titles.some((t) => t.length > 40)) warn("anuncio", `${label}: título com mais de 40 letras pode ser cortado.`, i.id);
    if (i.feed && i.vertical && i.description.trim()) warn("anuncio", `${label}: com dois arquivos (Feed e vertical) a descrição não é enviada ao Meta.`, i.id);
    if (!i.vertical && i.feed) warn("anuncio", `${label}: sem arquivo vertical, o mesmo arquivo vai também para Stories e Reels.`, i.id);
    if (i.vertical && !i.feed) warn("anuncio", `${label}: só o arquivo vertical; ele vai para todos os posicionamentos.`, i.id);
  }
  return out;
}

/** O que impede de SUBIR (além da conferência): arquivos ainda não enviados ao Meta. */
export function esteiraPublishBlockers(d: EsteiraDraft): CheckItem[] {
  const out = checkEsteira(d).filter((x) => x.level === "erro");
  const pending = mediaToPrepare(d);
  if (pending.length) out.push({ level: "erro", where: "anuncio", message: `${pending.length} arquivo(s) ainda não foram enviados ao Meta. Clique em "Enviar arquivos ao Meta".` });
  return out;
}

/** Conjunto principal + os extras, nessa ordem. */
export const esteiraTargets = (d: EsteiraDraft): EsteiraTarget[] => (d.target ? [d.target, ...d.extraTargets] : []);

/**
 * Agrupa os conjuntos que têm as mesmas plataformas (lidas do Meta): o mesmo criativo serve para todos do grupo.
 * Devolve, para cada conjunto, o número do grupo (0, 1, 2...).
 */
export function platformGroups(platformsByTarget: string[][]): number[] {
  const keys: string[] = [];
  return platformsByTarget.map((p) => {
    const k = [...new Set(p)].sort().join(",");
    const at = keys.indexOf(k);
    if (at >= 0) return at;
    keys.push(k);
    return keys.length - 1;
  });
}

export interface EsteiraStep { kind: "criativo" | "anuncio"; localId: string; name: string; position: number; target: number; group: number }

/**
 * Ordem de criação: para cada criativo, o criativo (um por grupo de plataformas) e o anúncio em cada conjunto.
 * Sem `groups`, cada conjunto é um grupo próprio. Com um conjunto só, fica criativo, anúncio, criativo, anúncio...
 */
export function esteiraPlan(d: EsteiraDraft, groups?: number[]): EsteiraStep[] {
  const targets = esteiraTargets(d);
  const n = Math.max(targets.length, 1);
  const g = Array.from({ length: n }, (_, t) => groups?.[t] ?? t);
  const groupIds = [...new Set(g)];
  const several = targets.length > 1;
  const steps: Omit<EsteiraStep, "position">[] = [];
  for (const i of d.items) {
    for (const group of groupIds) {
      const first = g.indexOf(group);
      steps.push({ kind: "criativo", localId: i.id, name: groupIds.length > 1 ? `${i.name} (para ${targets[first]?.adSetName ?? "conjunto"})` : i.name, target: first, group });
      g.forEach((gg, t) => {
        if (gg === group) steps.push({ kind: "anuncio", localId: i.id, name: several ? `${i.name} → ${targets[t]?.adSetName ?? "conjunto"}` : i.name, target: t, group });
      });
    }
  }
  return steps.map((x, position) => ({ ...x, position }));
}

/**
 * Nomes em sequência a partir do primeiro: "ADS-01 | BLACK | 30/11/26" → "ADS-01 ...", "ADS-02 ...", "ADS-03 ...".
 * Usa o PRIMEIRO número do nome (mantém os zeros à esquerda). Sem número, acrescenta " 01", " 02"...
 */
export function sequenceNames(first: string, count: number): string[] {
  const base = first.trim();
  const m = /\d+/.exec(base);
  if (!base) return [];
  if (!m) return Array.from({ length: count }, (_, i) => `${base} ${String(i + 1).padStart(2, "0")}`);
  const start = Number(m[0]);
  return Array.from({ length: count }, (_, i) => `${base.slice(0, m.index)}${String(start + i).padStart(m[0].length, "0")}${base.slice(m.index + m[0].length)}`.slice(0, 200));
}
