import { Copy, ExternalLink, Link2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Field, Select } from "@/components/ui/field.tsx";
import { AccountPicker } from "@/features/campaign-builder/AccountPicker.tsx";
import { type ActiveCreatives, type ActivePost, useAccountAdSets, useAccountCampaigns, useActiveCreatives } from "@/features/campaign-builder/api.ts";
import { errorMessage } from "@/lib/errors.ts";
import { toast } from "@/lib/toastStore.ts";

/** Texto para colar no WhatsApp: um anúncio (e quantos mais usam o mesmo post) e o link do Instagram por linha. */
export function linksText(posts: ActivePost[]): string {
  return posts
    .filter((p) => p.permalink)
    .map((p) => `${p.ads[0].name}${p.ads.length > 1 ? ` (+${p.ads.length - 1} anúncio${p.ads.length > 2 ? "s" : ""})` : ""}: ${p.permalink}`)
    .join("\n");
}

export type CampaignSituation = "ativas" | "desativadas" | "todas";
/** Campanha ativa = effective_status ACTIVE no Meta (o que o CRM sincronizou). */
export const matchesSituation = (status: string | null | undefined, s: CampaignSituation) =>
  s === "todas" || (s === "ativas" ? status === "ACTIVE" : status !== "ACTIVE");

/** 01/12/2026: só os anúncios de um conjunto (pelo nome que o Meta devolve); posts sem anúncio desse conjunto saem. */
export function filterByAdSet(data: ActiveCreatives, adSetName: string): ActiveCreatives {
  if (!adSetName) return data;
  const posts = data.posts.map((p) => ({ ...p, ads: p.ads.filter((a) => a.adSetName === adSetName) })).filter((p) => p.ads.length > 0);
  const withoutPost = data.withoutPost.filter((a) => a.adSetName === adSetName);
  return { ...data, posts, withoutPost, totalAds: posts.reduce((n, p) => n + p.ads.length, 0) + withoutPost.length };
}

/**
 * Etapa 55.2 (01/12/2026): anúncios ATIVOS de uma conta ou campanha com o link do post no Instagram
 * (o mesmo do botão "Ver no Instagram na web" do Gerenciador). Nunca mostra link do Facebook.
 * O número de comentários não aparece: o Meta devolveu 0 em anúncios que têm comentários (teste 55.1).
 */
export function ActiveCreativesPage() {
  const [accountId, setAccountId] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [situation, setSituation] = useState<CampaignSituation>("ativas");
  const [adSetId, setAdSetId] = useState("");
  const campaigns = useAccountCampaigns(accountId || null);
  const adSets = useAccountAdSets(accountId || null);
  const campaignOptions = (campaigns.data ?? []).filter((c) => matchesSituation(c.effective_status, situation));
  const adSetOptions = (adSets.data ?? []).filter((g) => g.campaign?.external_id === campaignId)
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
  const adSetName = adSetOptions.find((g) => g.external_id === adSetId)?.name ?? "";
  // Com "desativadas", só busca depois de escolher a campanha (sem campanha viriam os anúncios das campanhas ativas).
  const canQuery = !!accountId && (situation !== "desativadas" || !!campaignId);
  const result = useActiveCreatives(canQuery ? accountId : null, campaignId || null);
  const data = result.data ? filterByAdSet(result.data, adSetName) : undefined;
  const comLink = (data?.posts ?? []).filter((p) => p.permalink);

  async function copyAll() {
    const text = linksText(data?.posts ?? []);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${comLink.length} link(s) copiado(s).`);
    } catch {
      toast.error("Não deu para copiar. Selecione os links e copie à mão.");
    }
  }

  return (
    <div className="space-y-6" data-testid="criativos-ativos">
      <header>
        <h1 className="text-xl font-semibold">Criativos ativos</h1>
        <p className="text-sm text-slate-500">Os anúncios que estão rodando agora, com o link do post no Instagram (onde ficam os comentários). Lido no Meta na hora.</p>
      </header>

      <Card className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <AccountPicker label="Conta de anúncio (Meta)" value={accountId} onChange={(id) => { setAccountId(id); setCampaignId(""); setAdSetId(""); }} />
        <Field label="Situação da campanha">
          {(id) => (
            <Select id={id} value={situation} disabled={!accountId} onChange={(e) => { setSituation(e.target.value as CampaignSituation); setCampaignId(""); setAdSetId(""); }}>
              <option value="ativas">Campanhas ativas</option>
              <option value="desativadas">Campanhas desativadas</option>
              <option value="todas">Todas as campanhas</option>
            </Select>
          )}
        </Field>
        <Field label="Campanha" hint="Da mais recente para a mais antiga.">
          {(id) => (
            <Select id={id} value={campaignId} disabled={!accountId} onChange={(e) => { setCampaignId(e.target.value); setAdSetId(""); }}>
              <option value="">{situation === "desativadas" ? "Escolha a campanha..." : "Todas as campanhas da conta"}</option>
              {campaignOptions.map((c) => (
                <option key={c.external_id} value={c.external_id}>{c.name}{c.effective_status && c.effective_status !== "ACTIVE" ? ` (${c.effective_status.toLowerCase()})` : ""}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Conjunto de anúncios" hint={campaignId ? undefined : "Escolha a campanha para filtrar por conjunto."}>
          {(id) => (
            <Select id={id} value={adSetId} disabled={!campaignId} onChange={(e) => setAdSetId(e.target.value)}>
              <option value="">Todos os conjuntos da campanha</option>
              {adSetOptions.map((g) => (
                <option key={g.id} value={g.external_id}>{g.name}{g.effective_status && g.effective_status !== "ACTIVE" ? ` (${g.effective_status.toLowerCase()})` : ""}</option>
              ))}
            </Select>
          )}
        </Field>
      </Card>
      {accountId && situation !== "ativas" && <p className="text-xs text-slate-500">Lembrete: campanha desativada não tem anúncio rodando; a lista só mostra anúncios ativos.</p>}

      {!accountId && <p className="text-sm text-slate-500">Escolha a conta para ver os criativos ativos.</p>}
      {accountId && !canQuery && <p className="text-sm text-slate-500">Escolha a campanha desativada que você quer ver.</p>}
      {result.isFetching && <p className="text-sm text-slate-500" role="status">Lendo os anúncios ativos no Meta...</p>}
      {result.error && <Alert tone="error">{errorMessage(result.error)}</Alert>}

      {data && !result.isFetching && (
        <section className="space-y-3" aria-labelledby="ca-lista">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="ca-lista" className="text-base font-semibold" data-testid="ca-resumo">
              {data.totalAds} anúncio(s) ativo(s) · {data.posts.length} post(s) no Instagram
            </h2>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => void result.refetch()}><RefreshCw className="size-4" aria-hidden /> Atualizar</Button>
              <Button disabled={comLink.length === 0} onClick={() => void copyAll()} data-testid="ca-copiar"><Copy className="size-4" aria-hidden /> Copiar todos os links</Button>
            </div>
          </div>
          {data.truncated && <Alert tone="info">A conta tem muitos anúncios ativos; a lista mostra os primeiros. Escolha uma campanha para ver todos dela.</Alert>}
          {data.totalAds === 0 && <Card className="p-4 text-sm text-slate-600">Nenhum anúncio ativo {adSetId ? "neste conjunto" : campaignId ? "nesta campanha" : "nesta conta"} agora.</Card>}

          <ul className="space-y-2">
            {data.posts.map((p) => (
              <li key={p.mediaId}>
                <Card className="flex gap-3 p-3" data-testid="ca-post">
                  {p.thumbnail ? <img src={p.thumbnail} alt="" className="size-16 shrink-0 rounded-lg object-cover" loading="lazy" /> : <div className="size-16 shrink-0 rounded-lg bg-slate-100" aria-hidden />}
                  <div className="min-w-0 flex-1 space-y-1">
                    {p.ads.map((a) => (
                      <p key={a.id} className="truncate text-sm"><span className="font-medium text-slate-900">{a.name}</span> <span className="text-slate-500">· {a.adSetName}{campaignId ? "" : ` · ${a.campaignName}`}</span></p>
                    ))}
                    {p.ads.length > 1 && <p className="text-xs text-slate-500">{p.ads.length} anúncios usam o mesmo post (os comentários são os mesmos).</p>}
                    {p.permalink ? (
                      <a href={p.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-sm font-medium text-brand-700 hover:underline" data-testid="ca-link">
                        <Link2 className="size-4 shrink-0" aria-hidden /> {p.permalink} <ExternalLink className="size-3.5 shrink-0" aria-hidden />
                      </a>
                    ) : <p className="text-sm text-amber-700">O Meta não devolveu o link deste post.</p>}
                  </div>
                </Card>
              </li>
            ))}
          </ul>

          {data.withoutPost.length > 0 && (
            <Card className="p-4" data-testid="ca-sem-post">
              <h3 className="text-sm font-semibold text-slate-900">Sem post no Instagram ({data.withoutPost.length})</h3>
              <p className="mb-2 text-xs text-slate-500">Anúncios ativos que não têm post no Instagram (por exemplo, só no Facebook). O link do Facebook não é mostrado.</p>
              <ul className="space-y-1 text-sm">
                {data.withoutPost.map((a) => <li key={a.id}><span className="font-medium">{a.name}</span> <span className="text-slate-500">· {a.adSetName}</span></li>)}
              </ul>
            </Card>
          )}
        </section>
      )}
    </div>
  );
}
