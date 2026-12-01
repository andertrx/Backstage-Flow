/**
 * Etapa 55.2 (01/12/2026) — Criativos ativos com o link do Instagram.
 * Lista os anúncios ATIVOS (da conta ou de uma campanha) e, para cada post do Instagram usado pelos criativos,
 * o link do post (o mesmo do botão "Ver no Instagram na web"). Nunca usa link do Facebook.
 * Teste 55.1: o Meta devolve `permalink` dos posts de anúncio (media_product_type = AD) com o token da conexão;
 * a consulta de vários posts numa chamada (?ids=) não existe mais na v26, então é um post por chamada.
 * O número de comentários NÃO é usado: o Meta devolveu 0 em anúncios que têm comentários.
 */

export const MAX_ADS = 400;
export const MAX_POSTS = 150;
const CONCURRENCY = 6;

export interface MetaAdRow {
  id?: string;
  name?: string;
  account_id?: string;
  adset?: { id?: string; name?: string };
  campaign?: { id?: string; name?: string };
  creative?: { id?: string; thumbnail_url?: string; effective_instagram_media_id?: string };
}

export interface ActiveAd { id: string; name: string; adSetName: string; campaignName: string }
export interface ActivePost {
  mediaId: string;
  /** Link do post no Instagram; null quando o Meta não devolveu. */
  permalink: string | null;
  thumbnail: string;
  ads: ActiveAd[];
}
export interface ActiveCreativesResult {
  posts: ActivePost[];
  /** Anúncios ativos sem post no Instagram (ex.: só Facebook). */
  withoutPost: (ActiveAd & { thumbnail: string })[];
  totalAds: number;
  /** true quando a lista passou do limite e foi cortada. */
  truncated: boolean;
}

const s = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");
const httpsOrEmpty = (v: unknown) => (typeof v === "string" && v.startsWith("https://") ? v.slice(0, 2000) : "");
const igPermalink = (v: unknown) => (typeof v === "string" && /^https:\/\/(www\.)?instagram\.com\//.test(v) ? v.slice(0, 300) : null);

/** Junta os anúncios pelo post do Instagram (dois anúncios com o mesmo criativo = um post). Puro, para testar. */
export function groupActiveCreatives(ads: MetaAdRow[], links: Map<string, { permalink: string | null; thumbnail: string }>, accountExternalId: string): ActiveCreativesResult {
  const acct = accountExternalId.replace(/^act_/, "");
  const mine = ads.filter((a) => typeof a.id === "string" && (!a.account_id || String(a.account_id).replace(/^act_/, "") === acct));
  const posts = new Map<string, ActivePost>();
  const withoutPost: ActiveCreativesResult["withoutPost"] = [];
  for (const a of mine) {
    const ad: ActiveAd = { id: String(a.id), name: s(a.name), adSetName: s(a.adset?.name), campaignName: s(a.campaign?.name) };
    const media = s(a.creative?.effective_instagram_media_id, 40);
    const thumb = httpsOrEmpty(a.creative?.thumbnail_url);
    if (!/^\d{5,40}$/.test(media)) { withoutPost.push({ ...ad, thumbnail: thumb }); continue; }
    const got = links.get(media);
    const p = posts.get(media) ?? { mediaId: media, permalink: got?.permalink ?? null, thumbnail: got?.thumbnail || thumb, ads: [] };
    p.ads.push(ad);
    posts.set(media, p);
  }
  const byName = (x: { name: string }, y: { name: string }) => x.name.localeCompare(y.name, "pt-BR", { numeric: true });
  const list = [...posts.values()].map((p) => ({ ...p, ads: p.ads.sort(byName) }))
    .sort((x, y) => byName(x.ads[0], y.ads[0]));
  return { posts: list, withoutPost: withoutPost.sort(byName), totalAds: mine.length, truncated: false };
}

export interface ActiveDeps {
  getAll: (path: string, params: Record<string, string>) => Promise<MetaAdRow[]>;
  get: (path: string, params: Record<string, string>) => Promise<Record<string, unknown>>;
}

/** Lê do Meta (só leitura). campaignId = código da campanha no Meta, ou null para a conta toda. */
export async function fetchActiveCreatives(deps: ActiveDeps, accountExternalId: string, campaignId: string | null): Promise<ActiveCreativesResult> {
  const path = campaignId ? `${campaignId}/ads` : `act_${accountExternalId.replace(/^act_/, "")}/ads`;
  const all = await deps.getAll(path, {
    fields: "id,name,account_id,adset{id,name},campaign{id,name},creative{id,thumbnail_url,effective_instagram_media_id}",
    effective_status: JSON.stringify(["ACTIVE"]),
    limit: "100",
  });
  const ads = all.slice(0, MAX_ADS);
  const medias = [...new Set(ads.map((a) => s(a.creative?.effective_instagram_media_id, 40)).filter((m) => /^\d{5,40}$/.test(m)))].slice(0, MAX_POSTS);
  const links = new Map<string, { permalink: string | null; thumbnail: string }>();
  for (let i = 0; i < medias.length; i += CONCURRENCY) {
    await Promise.all(medias.slice(i, i + CONCURRENCY).map(async (m) => {
      try {
        const got = await deps.get(m, { fields: "permalink,thumbnail_url,media_url,media_type" });
        links.set(m, { permalink: igPermalink(got.permalink), thumbnail: httpsOrEmpty(got.thumbnail_url) || (got.media_type === "IMAGE" ? httpsOrEmpty(got.media_url) : "") });
      } catch {
        links.set(m, { permalink: null, thumbnail: "" });
      }
    }));
  }
  const r = groupActiveCreatives(ads, links, accountExternalId);
  return { ...r, truncated: all.length > MAX_ADS || medias.length >= MAX_POSTS };
}
