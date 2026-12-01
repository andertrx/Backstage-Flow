import { describe, expect, it } from "vitest";
import { linksText } from "./ActiveCreativesPage.tsx";

describe("criativos ativos: texto para copiar (55.2)", () => {
  it("um link por post, diz quantos anúncios usam o mesmo post e pula os sem link", () => {
    const ad = (name: string) => ({ id: name, name, adSetName: "CJ", campaignName: "CP" });
    expect(linksText([
      { mediaId: "1", permalink: "https://www.instagram.com/p/A/", thumbnail: "", ads: [ad("[AD-11]")] },
      { mediaId: "2", permalink: "https://www.instagram.com/p/B/", thumbnail: "", ads: [ad("[AD-9.1]"), ad("[AD-9.1]")] },
      { mediaId: "3", permalink: null, thumbnail: "", ads: [ad("[AD-20]")] },
    ])).toBe("[AD-11]: https://www.instagram.com/p/A/\n[AD-9.1] (+1 anúncio): https://www.instagram.com/p/B/");
  });
});

describe("criativos ativos: filtros (01/12)", () => {
  it("situação da campanha e conjunto", async () => {
    const { filterByAdSet, matchesSituation } = await import("./ActiveCreativesPage.tsx");
    expect(matchesSituation("ACTIVE", "ativas")).toBe(true);
    expect(matchesSituation("PAUSED", "ativas")).toBe(false);
    expect(matchesSituation("PAUSED", "desativadas")).toBe(true);
    expect(matchesSituation(null, "todas")).toBe(true);
    const ad = (id: string, adSetName: string) => ({ id, name: id, adSetName, campaignName: "CP" });
    const data = {
      posts: [
        { mediaId: "1", permalink: "https://www.instagram.com/p/A/", thumbnail: "", ads: [ad("a", "CJ-01"), ad("b", "CJ-02")] },
        { mediaId: "2", permalink: "https://www.instagram.com/p/B/", thumbnail: "", ads: [ad("c", "CJ-02")] },
      ],
      withoutPost: [{ ...ad("d", "CJ-01"), thumbnail: "" }], totalAds: 4, truncated: false,
    };
    const f = filterByAdSet(data, "CJ-01");
    expect(f.posts.map((p) => p.ads.map((a) => a.id))).toEqual([["a"]]);
    expect(f.withoutPost.map((a) => a.id)).toEqual(["d"]);
    expect(f.totalAds).toBe(2);
    expect(filterByAdSet(data, "")).toBe(data);
  });
});

describe("criativos ativos: um de cada (55.4)", () => {
  it("junta pelo arquivo; sem arquivo, pelo nome; prefere o post com link e com mais anúncios", async () => {
    const { onePerCreative } = await import("./ActiveCreativesPage.tsx");
    const ad = (id: string, name: string) => ({ id, name, adSetName: "CJ", campaignName: "CP" });
    const post = (mediaId: string, assetKey: string, permalink: string | null, ads: ReturnType<typeof ad>[]) => ({ mediaId, assetKey, permalink, thumbnail: "", ads });
    const g = onePerCreative([
      post("1", "v:9", null, [ad("a", "[AD-11]")]),
      post("2", "v:9", "https://www.instagram.com/p/X/", [ad("b", "[AD-11] cópia")]),
      post("3", "v:9", "https://www.instagram.com/p/Y/", [ad("c", "[AD-11]"), ad("d", "[AD-11]")]),
      post("4", "", "https://www.instagram.com/p/Z/", [ad("e", "[AD-05]")]),
      post("5", "", "https://www.instagram.com/p/W/", [ad("f", "[AD-05] ")]),
    ]);
    expect(g.map((x) => x.rep.mediaId)).toEqual(["4", "3"]);
    expect(g[1].others.map((o) => o.mediaId)).toEqual(["2", "1"]);
    expect(g[0].others.map((o) => o.mediaId)).toEqual(["5"]);
  });
});
