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
