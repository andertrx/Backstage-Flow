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
