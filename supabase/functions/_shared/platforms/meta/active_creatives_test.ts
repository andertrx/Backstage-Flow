import { assertEquals } from "jsr:@std/assert@1";
import { fetchActiveCreatives, groupActiveCreatives, type MetaAdRow } from "./active_creatives.ts";

const ad = (id: string, name: string, media: string | null, account = "1238140437148137"): MetaAdRow => ({
  id, name, account_id: account, adset: { id: "s", name: "CJ-01" }, campaign: { id: "c", name: "CP-7.5" },
  creative: { id: `cr${id}`, thumbnail_url: `https://thumb/${id}.jpg`, ...(media ? { effective_instagram_media_id: media } : {}) },
});

Deno.test("criativos ativos: agrupa anúncios do mesmo post, separa os sem post e ignora outra conta", () => {
  const links = new Map([["17913381087308115", { permalink: "https://www.instagram.com/p/DfyH5pxAgg8/", thumbnail: "https://ig/t.jpg" }]]);
  const r = groupActiveCreatives([
    ad("2", "[AD-9.1]", "17913381087308115"), ad("1", "[AD-9.1] cópia", "17913381087308115"),
    ad("3", "[AD-05] só Facebook", null), ad("4", "de outra conta", "18000000000000001", "999"),
  ], links, "act_1238140437148137");
  assertEquals(r.totalAds, 3);
  assertEquals(r.posts.length, 1);
  assertEquals(r.posts[0].permalink, "https://www.instagram.com/p/DfyH5pxAgg8/");
  assertEquals(r.posts[0].ads.map((a) => a.id), ["2", "1"]);
  assertEquals(r.withoutPost.map((a) => a.name), ["[AD-05] só Facebook"]);
});

Deno.test("criativos ativos: um post por chamada, só ativos, nunca link do Facebook", async () => {
  const calls: { path: string; params: Record<string, string> }[] = [];
  const r = await fetchActiveCreatives({
    getAll: (path, params) => { calls.push({ path, params }); return Promise.resolve([ad("1", "[AD-11]", "111111"), ad("2", "[AD-12]", "222222")]); },
    get: (path) => {
      calls.push({ path, params: {} });
      return Promise.resolve(path === "111111" ? { permalink: "https://www.instagram.com/p/AAA/" } : { permalink: "https://www.facebook.com/x" });
    },
  }, "1238140437148137", "120250000000001");
  assertEquals(calls[0].path, "120250000000001/ads");
  assertEquals(JSON.parse(calls[0].params.effective_status), ["ACTIVE"]);
  assertEquals(calls.slice(1).map((c) => c.path).sort(), ["111111", "222222"]);
  assertEquals(r.posts.map((p) => p.permalink), ["https://www.instagram.com/p/AAA/", null]);
});
