import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { OutfitActions } from "@/components/outfits/outfit-actions";
import { OutfitCollage } from "@/components/outfits/outfit-collage";
import { OutfitModelView } from "@/components/outfits/outfit-model-view";
import { getDefaultModelType } from "@/lib/db/style";
import { isImageAiConfigured } from "@/lib/ai/client";
import { estimateImageCostUsd } from "@/lib/ai/pricing";
import { modelForFeature } from "@/lib/ai/models";
import { signImagePaths } from "@/lib/db/images";
import { createClient } from "@/lib/supabase/server";
import { isVisualizationCurrent, type ModelType } from "@/lib/outfits/visualization";
import { requireUser } from "@/lib/auth";
import { getCollections, getOutfitDetail } from "@/lib/db/outfits";
import { checkOutfit } from "@/lib/outfits/slots";
import { FORMALITY, SEASONS, SLOTS, STYLES, labelFor } from "@/lib/wardrobe/vocabulary";
import { itemStatusLabels } from "@/lib/db/types";

const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export async function generateMetadata({ params }: PageProps<"/outfits/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!isUuid(id)) return { title: "Outfit" };
  const o = await getOutfitDetail(id);
  return { title: o?.name ?? "Outfit" };
}

export default async function OutfitDetailPage({ params }: PageProps<"/outfits/[id]">) {
  await requireUser();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [o, collections] = await Promise.all([getOutfitDetail(id), getCollections()]);
  if (!o) notFound();

  const check = checkOutfit(o.items);
  const vis = o.ai_metadata.visualization as { path?: string; itemIds?: string[]; modelType?: ModelType } | undefined;
  const visUrl = vis?.path ? ((await signImagePaths(await createClient(), [vis.path])).get(vis.path) ?? null) : null;
  const unavailable = o.items.filter((i) => i.status !== "available");
  const tips = Array.isArray(o.ai_metadata.stylingTips) ? (o.ai_metadata.stylingTips as string[]) : [];
  const purchaseHint = typeof o.ai_metadata.optionalPurchaseHint === "string" ? o.ai_metadata.optionalPurchaseHint : null;
  const meta = [
    ...o.occasions,
    ...o.styles.map((s) => labelFor(STYLES, s)),
    ...o.seasons.map((s) => labelFor(SEASONS, s)),
    o.formality ? `Formalität ${o.formality} · ${FORMALITY[o.formality as keyof typeof FORMALITY]}` : null,
  ].filter(Boolean);

  return (
    <article>
      <Link href="/outfits" className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.5} />
        Meine Outfits
      </Link>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div>
          <OutfitCollage pieces={o.items.map((i) => ({ ...i, unavailable: i.status !== "available" }))} />
          <div className="mt-6">
            <OutfitModelView
              outfitId={o.id}
              imageUrl={visUrl}
              current={isVisualizationCurrent(vis?.itemIds, o.items.map((i) => i.itemId))}
              defaultModelType={await getDefaultModelType()}
              configured={isImageAiConfigured()}
              costUsd={estimateImageCostUsd(modelForFeature("outfit_visualization"))}
            />
          </div>
        </div>
        <div className="space-y-8">
          <header>
            <p className="eyebrow mb-2">{o.source === "generator" ? "KI-Vorschlag" : o.source === "stylist" ? "Vom KI-Stylisten" : "Outfit"}</p>
            <h1 className="font-display text-4xl leading-tight font-medium text-ink">{o.name}</h1>
            {meta.length > 0 && <p className="mt-3 text-sm text-muted">{meta.join(" · ")}</p>}
            <p className="mt-2 text-sm text-muted">
              {o.wear_count > 0
                ? `${o.wear_count}× getragen, zuletzt am ${new Date(`${o.last_worn_on}T12:00:00`).toLocaleDateString("de-DE")}`
                : "Noch nie getragen"}
            </p>
          </header>

          {(!check.complete || unavailable.length > 0) && (
            <div className="rounded-(--radius-card) border border-line bg-sunken p-4 text-sm text-ink-soft">
              {!check.complete && <p>Unvollständig: {check.problems.join(" ")}</p>}
              {unavailable.length > 0 && (
                <p className={check.complete ? "" : "mt-1"}>
                  Derzeit nicht verfügbar: {unavailable.map((i) => `${i.name} (${itemStatusLabels[i.status]})`).join(", ")}
                </p>
              )}
            </div>
          )}

          <OutfitActions
            id={o.id}
            name={o.name}
            isFavorite={o.is_favorite}
            rating={o.rating}
            items={o.items.map((i) => ({ itemId: i.itemId, name: i.name, status: i.status }))}
            collections={collections}
            collectionIds={o.collectionIds}
            wearHistory={o.wearHistory}
          />

          <section aria-labelledby="items-h">
            <h2 id="items-h" className="eyebrow mb-3">Teile</h2>
            <ul className="divide-y divide-line rounded-(--radius-card) border border-line bg-surface">
              {o.items.map((i) => (
                <li key={i.itemId}>
                  <Link href={`/wardrobe/${i.itemId}`} className="flex items-center gap-3 px-3 py-2 hover:bg-sunken">
                    <div className="h-14 w-11 shrink-0 overflow-hidden rounded-sm bg-sunken">
                      {i.thumbnailUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={i.thumbnailUrl} alt="" className="h-full w-full object-contain" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm text-ink">{i.name}</p>
                      <p className="text-xs text-muted">{[SLOTS[i.slot], i.brand, i.primary_color].filter(Boolean).join(" · ")}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {(o.rationale || tips.length > 0 || purchaseHint) && (
            <section aria-labelledby="why-h" className="space-y-3 text-[15px] leading-relaxed text-ink-soft">
              <h2 id="why-h" className="eyebrow">Warum es funktioniert</h2>
              {o.rationale && <p>{o.rationale}</p>}
              {tips.length > 0 && (
                <ul className="list-disc space-y-1 pl-5">
                  {tips.map((t) => <li key={t}>{t}</li>)}
                </ul>
              )}
              {purchaseHint && <p className="text-sm text-muted">Optionaler Kaufhinweis: {purchaseHint}</p>}
            </section>
          )}

          {(o.notes || o.description) && (
            <section aria-labelledby="notes-h">
              <h2 id="notes-h" className="eyebrow mb-2">Notizen</h2>
              <p className="text-[15px] whitespace-pre-line text-ink-soft">{o.notes ?? o.description}</p>
            </section>
          )}
        </div>
      </div>
    </article>
  );
}
