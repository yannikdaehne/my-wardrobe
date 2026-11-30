import type { Metadata } from "next";
import { Layers, Plus, Sparkles } from "lucide-react";
import { CollectionBar } from "@/components/outfits/collection-bar";
import { OutfitTile } from "@/components/outfits/outfit-tile";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";
import { getCollections, listOutfits } from "@/lib/db/outfits";
import { groupByOccasion } from "@/lib/outfits/grouping";

export const metadata: Metadata = { title: "Meine Outfits" };

export default async function OutfitsPage({ searchParams }: PageProps<"/outfits">) {
  await requireUser();
  const sp = await searchParams;
  const collections = await getCollections();
  const collection = typeof sp.collection === "string" && collections.some((c) => c.id === sp.collection) ? sp.collection : null;
  const favorites = sp.favorite === "1";
  const outfits = await listOutfits({ collection: collection ?? undefined, favorite: favorites });
  const filtered = Boolean(collection || favorites);

  return (
    <>
      <PageHeader
        eyebrow="Outfits"
        title="Meine Outfits"
        description="Gespeicherte Kombinationen aus deinem Kleiderschrank – nach Anlass geordnet, dazu deine Sammlungen."
        actions={
          <>
            <ButtonLink href="/generator" variant="secondary" size="md">
              <Sparkles aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Generieren
            </ButtonLink>
            <ButtonLink href="/outfits/new" size="md">
              <Plus aria-hidden className="h-4 w-4" strokeWidth={1.5} /> Neues Outfit
            </ButtonLink>
          </>
        }
      />
      <CollectionBar collections={collections} active={collection} favorites={favorites} />
      {outfits.length === 0 ? (
        <EmptyState
          icon={Layers}
          title={filtered ? "Hier ist noch nichts" : "Noch keine Outfits"}
          description={
            filtered
              ? "Füge Outfits in der Detailansicht einer Sammlung hinzu oder markiere sie als Favorit."
              : "Stelle dein erstes Outfit selbst zusammen oder lass dir Vorschläge aus deinem Kleiderschrank generieren."
          }
          action={!filtered && <ButtonLink href="/outfits/new">Outfit zusammenstellen</ButtonLink>}
        />
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">{outfits.length === 1 ? "1 Outfit" : `${outfits.length} Outfits`}</p>
          <div className="space-y-14">
            {groupByOccasion(outfits).map((group) => (
              <section key={group.key || "none"} aria-label={group.label}>
                <div className="mb-6 flex items-baseline gap-4">
                  <h2 className="font-display text-2xl leading-none text-ink">{group.label}</h2>
                  <span aria-hidden className="h-px flex-1 self-center bg-line" />
                  <span className="text-xs tracking-wide text-muted">{group.items.length === 1 ? "1 Outfit" : `${group.items.length} Outfits`}</span>
                </div>
                <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
                  {group.items.map((o) => (
                    <li key={o.id}>
                      <OutfitTile outfit={o} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
